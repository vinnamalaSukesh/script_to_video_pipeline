from diffusers import StableDiffusionPipeline, StableDiffusionImg2ImgPipeline, StableVideoDiffusionPipeline
import torch
from fastapi import FastAPI
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import base64
from io import BytesIO
from contextlib import asynccontextmanager
import requests
from PIL import Image
from typing import List
import tempfile
import os
from diffusers.utils import export_to_video
ml_models = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    print("Loading models... (first time downloads ~2GB)")
    device = "mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float32 if device == "cpu" else torch.float16
    
    # Load text-to-image pipeline
    pipe = StableDiffusionPipeline.from_pretrained(
        "runwayml/stable-diffusion-v1-5",
        torch_dtype=dtype,
    )
    ml_models["pipe"] = pipe.to(device)
    
    # Load image-to-image pipeline
    img2img_pipe = StableDiffusionImg2ImgPipeline.from_pretrained(
        "runwayml/stable-diffusion-v1-5",
        torch_dtype=dtype,
    )
    ml_models["img2img_pipe"] = img2img_pipe.to(device)

    img2video_pipe = StableVideoDiffusionPipeline.from_pretrained(
        "stabilityai/stable-video-diffusion-img2vid-xt",
        torch_dtype=dtype,
        variant="fp16"
    )
    
    # Prevent massive VRAM/MPS buffer allocations (e.g., 40GB OOM)
    img2video_pipe.enable_attention_slicing("max")
    ml_models["img2vid_pipe"] = img2video_pipe.to(device)  # For now, we can use the same pipeline for both img2img and img2vid
    
    print(f"Models ready on {device}!")
    yield
    ml_models.clear()

app = FastAPI(lifespan=lifespan)

# Allow your React frontend to call this
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class PromptRequest(BaseModel):
    prompt: str
    negative_prompt: str = "blurry, ugly, low quality, modern"
    width: int = 512
    height: int = 512
    steps: int = 20

@app.post("/generate")
def generate(req: PromptRequest):
    # Access the model via our dictionary
    image = ml_models["pipe"](
        prompt=req.prompt,
        negative_prompt=req.negative_prompt,
        width=req.width,
        height=req.height,
        num_inference_steps=req.steps,
    ).images[0]
    
    buf = BytesIO()
    image.save(buf, format="PNG")
    img_base64 = base64.b64encode(buf.getvalue()).decode()
    buf.seek(0)  # Reset the buffer pointer to the beginning so `requests` can read it
    
    return {"image": f"data:image/png;base64,{img_base64}"}
    # Upload to Cloudinary
    cloudinary_url = "https://api.cloudinary.com/v1_1/dgejnvhf2/upload"
    response = requests.post(
        cloudinary_url,
        files={"file": ("image.png", buf, "image/png")},
        data={"upload_preset": "sattvic-foods"}
    )
    
    if response.status_code != 200:
        raise HTTPException(status_code=500, detail="Failed to upload image to Cloudinary")
        
    return {"image": response.json().get("secure_url")}

@app.get("/health")
def health():
    return {"status": "ok"}

def load_image_from_url_or_base64(image_data: str) -> Image.Image:
    """Load an image from either a URL or base64 string."""
    if not image_data:
        raise ValueError("Image data is empty. A valid base image is required.")
        
    if image_data.startswith('data:image'):
        # It's a base64 string
        header, encoded = image_data.split(',', 1)
        image_bytes = base64.b64decode(encoded)
        return Image.open(BytesIO(image_bytes)).convert('RGB')
    elif image_data.startswith('http'):
        # It's a URL
        response = requests.get(image_data)
        response.raise_for_status()
        return Image.open(BytesIO(response.content)).convert('RGB')
        
    # Try decoding as raw base64 if no prefix is present
    try:
        return Image.open(BytesIO(base64.b64decode(image_data))).convert('RGB')
    except Exception:
        raise ValueError(f"Invalid image data format. Must be a URL or base64 string. Received: {image_data[:50]}...")

class Img2ImgRequest(BaseModel):
    prompt: str
    base_image: str  # URL or base64 string
    negative_prompt: str = "blurry, ugly, low quality"
    strength: float = 0.75  # How much to transform the image (0.0-1.0)
    width: int = 512
    height: int = 512
    steps: int = 20

@app.post("/img2img")
def img2img(req: Img2ImgRequest):
    """
    Image-to-image generation using a base image and a prompt.
    """
    try:
        # Load the base image
        init_image = load_image_from_url_or_base64(req.base_image)
        
        # Resize to target dimensions
        init_image = init_image.resize((req.width, req.height))
        
        # Generate new image
        image = ml_models["img2img_pipe"](
            prompt=req.prompt,
            image=init_image,
            strength=req.strength,
            negative_prompt=req.negative_prompt,
            num_inference_steps=req.steps,
        ).images[0]
        
        # Convert to base64
        buf = BytesIO()
        image.save(buf, format="PNG")
        img_base64 = base64.b64encode(buf.getvalue()).decode()
        
        return {"image": f"data:image/png;base64,{img_base64}"}
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Image generation failed: {str(e)}")

class Characters(BaseModel):
    name: str
    img_url: str
class img2vidRequest(BaseModel):
    script: str
    base_img: str #Base image url
    characters: List[Characters] #list of characters(name, image url)
@app.post("/img2vid")
def img2vid(req: img2vidRequest):
    """
    Image-to-video generation using a base image and a prompt.
    """
    try:
        # Load and resize base image (512x512 matches our base image size and heavily reduces memory)
        init_image = load_image_from_url_or_base64(req.base_img)
        init_image = init_image.resize((512, 512))
        
        # Generate video frames
        video_frames = ml_models["img2vid_pipe"](
            init_image,
            decode_chunk_size=4, # lower chunk size saves memory
            num_frames=14,       # reduce from 25 to 14 frames to save memory
            num_inference_steps=15, # slightly fewer steps for speed
            generator=torch.manual_seed(42)
        ).frames[0]
        
        # Save video to a temporary MP4 file
        video_path = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False).name
            
        export_to_video(video_frames, video_path, fps=7)
        
        # Convert MP4 to base64
        with open(video_path, "rb") as f:
            video_base64 = base64.b64encode(f.read()).decode()
            
        # Clean up
        os.remove(video_path)
        
        return {"video_url": f"data:video/mp4;base64,{video_base64}"}
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Video generation failed: {str(e)}")
    