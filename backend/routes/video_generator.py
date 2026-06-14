from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from langchain_core.messages import SystemMessage, HumanMessage
import aiohttp
import asyncio

router = APIRouter()
class Clip(BaseModel):
    title: str = Field(description="The title or heading of the clip.")
    visual_action: str = Field(description="Detailed description of the visual scene, characters, and camera angles.")
    voiceover: str = Field(description="The voiceover text, dialogue, or audio instructions for this clip.")
    start_time: str = Field(description="Start time of the clip in 'MM:SS' format.")
    end_time: str = Field(description="End time of the clip in 'MM:SS' format.")
class GeneratedScript(BaseModel):
    clips: list[Clip]
    
@router.post("/ws/character-images")
async def character_images(request: Request, script: GeneratedScript):
    """
    Endpoint to extract character names based on the provided script.
    """
    llm = request.app.state.model
    
    # Combine the visual action and voiceover from all clips for context
    script_content = "\n".join([f"Clip {i+1}: {c.visual_action} | Voiceover: {c.voiceover}" for i, c in enumerate(script.clips)])
    
    system_prompt = (
        "You are an expert script analyzer. Read the provided video script clips and extract the names or "
        "distinct descriptions of all the unique characters that appear in the scene. "
        "Return ONLY a comma-separated list of character names (e.g., 'John, Detective, The Old Man'). "
        "If there are no characters, return an empty string. Do not include any other conversational text."
    )
    
    messages = [
        SystemMessage(content=system_prompt),
        HumanMessage(content=f"Script:\n{script_content}")
    ]
    
    response = await llm.ainvoke(messages)
    characters_text = response.content.strip()
    
    # Parse the comma-separated string into a python list
    characters = [char.strip() for char in characters_text.split(",") if char.strip()]
    
    return {
        "message": "Character names extracted successfully",
        "characters": characters
    }

class VideoGenerationRequest(BaseModel):
    script: GeneratedScript
    base_images: list[str] = Field(description="List of base image URLs clip wise, used for image-to-video generation. Should be in the same order as clips.")
    character_images: dict[str, str] = Field(description="Mapping of character names to their image URLs, used for video generation. to maintain consistency of characters across clips.")

LOCAL_VIDEO_GEN_URL = "http://localhost:7806/img2vid"

@router.post("/ws/clip-wise-video-generate")
async def video_generate(api_request: Request, request: VideoGenerationRequest):
    """
    Endpoint to generate video clips based on the provided script and base images.
    """
    llm = api_request.app.state.model

    async def get_characters_in_clip(clip: Clip, all_characters: list[str]) -> list[str]:
        if not all_characters:
            return []
        prompt = (
            f"Given the following video clip details, identify which of the following characters "
            f"are present in the scene.\n\n"
            f"Characters: {', '.join(all_characters)}\n\n"
            f"Clip Action: {clip.visual_action}\n"
            f"Clip Voiceover: {clip.voiceover}\n\n"
            f"Return ONLY a comma-separated list of the exact character names present. If none are present, return an empty string."
        )
        try:
            response = await llm.ainvoke([HumanMessage(content=prompt)])
            detected = [c.strip() for c in response.content.split(",") if c.strip()]
            # Cross-reference with known characters to ensure exact name matches
            return [c for c in detected if c in all_characters]
        except Exception as e:
            print(f"Error extracting characters for clip: {e}")
            return []

    async def generate_single_video(clip: Clip, base_image: str, session: aiohttp.ClientSession):
        try:
            available_chars = list(request.character_images.keys())
            chars_in_clip = await get_characters_in_clip(clip, available_chars)
            
            clip_character_images = {
                char: request.character_images[char] 
                for char in chars_in_clip
            }

            prompt = f"{clip.visual_action}"
            
            characters_list = [
                {"name": name, "img_url": url}
                for name, url in clip_character_images.items()
            ]
            
            payload = {
                "script": prompt, 
                "base_img": base_image,
                "characters": characters_list
            }
            
            async with session.post(LOCAL_VIDEO_GEN_URL, json=payload) as r:
                if r.status == 200:
                    data = await r.json()
                    return data.get("video", "") or data.get("video_url", "")
                else:
                    print(f"Video generation failed with status {r.status}: {await r.text()}")
        except Exception as e:
            print(f"Error calling video generation: {e}")
        return ""

    # Generate videos sequentially to prevent overloading the local inference server
    video_urls = []
    timeout = aiohttp.ClientTimeout(total=3600)  # 1 hour timeout for heavy video generation
    async with aiohttp.ClientSession(timeout=timeout) as session:
        for i, clip in enumerate(request.script.clips):
            base_image = request.base_images[i] if i < len(request.base_images) else ""
            url = await generate_single_video(clip, base_image, session)
            video_urls.append(url)

    return {
        "message": "Video generation completed",
        "video_urls": video_urls
    }

class WholeVideoGenerationRequest(BaseModel):
    script: GeneratedScript
    clips: list[str] = Field(description="List of clip video URLs in order, used for whole video generation.")

@router.post("/ws/whole-video-generate")
async def whole_video_generate(request: WholeVideoGenerationRequest):
    """
    Endpoint to generate a whole video based on the provided script and clip videos.
    """
    # Note: To physically stitch the MP4 files, you will need to implement a function using
    # a library like `moviepy` or `ffmpeg-python` to download, concatenate, and re-encode the videos.
    # Below is the placeholder logic that organizes the final sequence structure.
    return {
        "message": "Whole video sequence assembled. Ready for stitching.",
        "final_video_sequence": request.clips,
        "stitching_required": True
    }