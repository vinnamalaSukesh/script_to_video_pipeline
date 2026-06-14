from fastapi import WebSocket, WebSocketDisconnect, APIRouter
from pydantic import BaseModel, Field
import traceback
import aiohttp

router = APIRouter(tags=["Image Generation"])
LOCAL_IMAGEN_URL = "http://localhost:7806/generate"
LOCAL_IMAGEN_IMG2IMG_URL = "http://localhost:7806/img2img"

class Clip(BaseModel):
    title: str = Field(description="The title or heading of the clip.")
    visual_action: str = Field(description="Detailed description of the visual scene, characters, and camera angles.")
    voiceover: str = Field(description="The voiceover text, dialogue, or audio instructions for this clip.")
    start_time: str = Field(description="Start time of the clip in 'MM:SS' format.")
    end_time: str = Field(description="End time of the clip in 'MM:SS' format.")
class GeneratedScript(BaseModel):
    clips: list[Clip]

def build_sketch_prompt(clip):
    return f"""
    Storyboard concept art.

    Style:
    - black and white pencil sketch
    - rough cinematic storyboard
    - hand drawn
    - monochrome
    - high contrast
    - minimal shading
    - no colors
    - concept frame for video generation

    Scene:
    {clip.visual_action}

    Title:
    {clip.title}

    Voiceover context:
    {clip.voiceover}

    Camera:
    cinematic composition, single frame

    Output:
    single storyboard frame
    """.strip()

async def generate_sketch(prompt):
    """
    Call local Stable Diffusion API for image generation.
    """
    async with aiohttp.ClientSession() as session:
        payload = {"prompt": prompt}
        async with session.post(LOCAL_IMAGEN_URL, json=payload) as r:
            result = await r.json()
            if r.status != 200:
                print(f"Local generation failed: {r.status} - {result}")
                return {"error": True, "detail": "Local image generation failed"}
            
            return result

async def generate_img2img(prompt, base_image, strength=0.75):
    """
    Call local Stable Diffusion API for image-to-image generation.
    """
    async with aiohttp.ClientSession() as session:
        payload = {
            "prompt": prompt,
            "base_image": base_image,
            "strength": strength
        }
        async with session.post(LOCAL_IMAGEN_IMG2IMG_URL, json=payload) as r:
            result = await r.json()
            if r.status != 200:
                print(f"Local img2img generation failed: {r.status} - {result}")
                return {"error": True, "detail": "Local image-to-image generation failed"}
            
            return result

@router.websocket('/ws/generate-images')
async def generate_images(websocket: WebSocket):
    await websocket.accept()
    try:
        data = await websocket.receive_json()
        script = GeneratedScript(**data)
        # print(script)
        await websocket.send_json({"type": "status", "message": f"Processing script with {len(script.clips)} clips..."})

        for index, clip in enumerate(script.clips):
            await websocket.send_json({
                "type": "status",
                "message": f"Submitting image generation job {index+1}..."
            })

            prompt = build_sketch_prompt(clip)

            # Generate image using local diffuser API
            result_data = await generate_sketch(prompt)
            print(f"Image generated for clip {index+1}")

            if result_data.get("error"):
                await websocket.send_json({
                    "type": "error",
                    "message": f"Failed to generate image for clip {index+1}"
                })
                continue

            # Send generated image directly to frontend
            await websocket.send_json({
                "type": "image_generated",
                "clip_index": index,
                "title": clip.title,
                "start_time": clip.start_time,
                "end_time": clip.end_time,
                "prompt": prompt,
                "voiceover": clip.voiceover,
                "visual_action": clip.visual_action,
                "image": result_data.get("image")
            })

        await websocket.send_json({"type": "status", "message": "All images generated successfully!"})
        await websocket.send_text("[TURN_END]")
        
        # Keep connection open for the chat phase
        while True:
            user_msg = await websocket.receive_text()
            if user_msg.strip().lower() == 'exit':
                await websocket.close()
                break
            await websocket.send_text("Image generation chat coming soon!")
            await websocket.send_text("[TURN_END]")
            
    except WebSocketDisconnect:
        print("Client disconnected from image generation session.")
    except Exception as e:
        print(f"Error in generate-images: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
            await websocket.close()
        except:
            pass


class RegenerateImageRequest(BaseModel):
    clip_index: int = Field(description="The index of the clip to regenerate")
    prompt: str = Field(description="The prompt for image regeneration")
    base_image: str = Field(default="", description="The base image URL or base64 string to modify (empty for text-to-image)")
    strength: float = Field(default=0.75, description="How much to transform the image (0.0-1.0)")

@router.post('/api/regenerate-image')
async def regenerate_single_image(request: RegenerateImageRequest):
    """
    Regenerate a single image for a specific clip using image-to-image generation.
    Falls back to text-to-image if no base image is provided.
    """
    try:
        print(f"Regenerating image for clip {request.clip_index} with prompt: {request.prompt}")
        
        # If we have a base image, use img2img; otherwise use text-to-image
        if request.base_image and request.base_image.strip():
            print(f"Using img2img with strength: {request.strength}")
            result_data = await generate_img2img(
                prompt=request.prompt,
                base_image=request.base_image,
                strength=request.strength
            )
        else:
            print("No base image provided, using text-to-image generation")
            result_data = await generate_sketch(request.prompt)
        
        if result_data.get("error"):
            return {
                "success": False,
                "error": "Failed to generate image"
            }
        
        return {
            "success": True,
            "clip_index": request.clip_index,
            "image": result_data.get("image"),
            "prompt": request.prompt
        }
    except Exception as e:
        print(f"Error in regenerate-image: {e}")
        traceback.print_exc()
        return {
            "success": False,
            "error": str(e)
        }