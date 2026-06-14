from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from langchain_core.messages import HumanMessage, AIMessage, SystemMessage
import traceback
from langgraph.graph import StateGraph, MessagesState, START
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import MemorySaver

LOCAL_VIDEO_GEN_URL = "http://localhost:7806/img2vid"

router = APIRouter()
class UserScript(BaseModel):
    description: str
    length: int #video length in seconds

@router.websocket("/ws/generate-script")
async def websocket_script_agent(websocket: WebSocket):
    await websocket.accept()
    
    llm = websocket.app.state.model
    
    # Define the LangGraph workflow
    workflow = StateGraph(MessagesState)
    
    async def call_model(state: MessagesState, config: RunnableConfig):
        response = await llm.ainvoke(state["messages"], config)
        return {"messages": response}
        
    workflow.add_node("agent", call_model)
    workflow.add_edge(START, "agent")
    memory = MemorySaver()
    app_graph = workflow.compile(checkpointer=memory)
    config = {"configurable": {"thread_id": "unique_session_id_per_ws"}}

    system_instruction = (
        "You are an elite video scriptwriter and director. Your task is to help the user create a highly engaging, "
        "well-paced video script.\n\n"
        "First, iteratively interview the user by asking sharp, clarifying questions (one or two at a time) "
        "about their vision, target audience, tone, and visual style. "
        "Once you have enough clarity, or if the user explicitly tells you they are ready, "
        "generate the final structured video script.\n\n"
        "CRITICAL: The final script will be fed into an automated video generation pipeline. "
        "You MUST structure the final script exactly as a series of clips. Each clip must clearly define the "
        "title, visual action, voiceover, and timeline.\n\n"
        "Use the following exact format for the final script:\n\n"
        "--- START SCRIPT ---\n"
        "**Clip 1: [Title]**\n"
        "- **Visual Action:** [Detailed description of the scene, camera angles, and visual elements]\n"
        "- **Voiceover/Audio:** [Spoken dialogue, voiceover script, or sound effects]\n"
        "- **Timeline:** [Start Time e.g., 0:00] to [End Time e.g., 0:15]\n\n"
        "**Clip 2: [Title]**\n"
        "- **Visual Action:** [...]\n"
        "- **Voiceover/Audio:** [...]\n"
        "- **Timeline:** [0:15] to [0:25]\n"
        "--- END SCRIPT ---\n\n"
        "Maintain this strict formatting so the downstream parser can easily extract the 'title', 'visual_action', "
        "'voiceover', 'start_time', and 'end_time' for each clip. There is no restriction on the number of clips."
    )
    try:
        initial_greeting = (
            "Hello! I'm your video scriptwriting assistant. To get started, please describe "
            "the video you want to create and any specific details you have in mind."
        )
        
        # Initialize graph memory with the system instruction and the first greeting
        await app_graph.aupdate_state(config, {"messages": [
            SystemMessage(content=system_instruction),
            AIMessage(content=initial_greeting)
        ]})

        await websocket.send_text(initial_greeting)
        await websocket.send_text("[TURN_END]")

        while True:
            user_input = await websocket.receive_text()
            if not user_input.strip():
                continue
            if user_input.strip().lower() == 'exit':
                await websocket.send_text("Ending the script generation session. Goodbye!")
                await websocket.close()
                break
            
            # Feed only the new human message to the graph; memory handles the rest
            input_state = {"messages": [HumanMessage(content=user_input)]}
            
            async for event in app_graph.astream_events(input_state, config, version="v2"):
                if (
                    event["event"] == "on_chat_model_stream" and 
                    event["metadata"].get("langgraph_node") == "agent"
                ):
                    chunk = event["data"]["chunk"]
                    if chunk.content:
                        await websocket.send_text(chunk.content)
            
            await websocket.send_text("[TURN_END]")

    except WebSocketDisconnect:
        print("Client disconnected from video script pipeline agent session.")
    except Exception as e:
        error_msg = str(e)
        print(f"Error encountered: {error_msg}")
        traceback.print_exc()
        try:
            await websocket.send_text(f"Oops! The AI provider encountered an issue: {error_msg}. Please try again in a few moments.")
            await websocket.send_text("[TURN_END]")
        except Exception:
            pass
        await websocket.close()


@router.websocket('/ws/generate-video')
async def generate_video(websocket: WebSocket):
    await websocket.accept()
    try:
        data = await websocket.receive_json()
        clips = data.get("clips", [])
        await websocket.send_json({"type": "status", "message": f"Processing {len(clips)} video clips..."})

        for index, clip in enumerate(clips):
            clip_index = clip.get("clip_index", index)
            await websocket.send_json({
                "type": "status",
                "message": f"Generating video for clip {clip_index+1}..."
            })

            image_url = clip.get("image_url")
            prompt = clip.get("prompt", "")

            if not image_url:
                await websocket.send_json({
                    "type": "error",
                    "message": f"Missing base image for clip {clip_index+1}"
                })
                continue

            # Generate video using local API
            result_data = await generate_img2vid(image_url, prompt)
            print(f"Video generated for clip {clip_index+1}")

            if result_data.get("error"):
                await websocket.send_json({
                    "type": "error",
                    "message": f"Failed to generate video for clip {clip_index+1}"
                })
                continue

            # Send generated video directly to frontend
            await websocket.send_json({
                "type": "video_generated",
                "clip_index": clip_index,
                "video_url": result_data.get("video")
            })

        await websocket.send_json({"type": "status", "message": "All videos generated successfully!"})
        await websocket.send_text("[TURN_END]")
        
        # Keep connection open for the chat phase
        while True:
            user_msg = await websocket.receive_text()
            if user_msg.strip().lower() == 'exit':
                await websocket.close()
                break
            await websocket.send_text("Video generation chat coming soon!")
            await websocket.send_text("[TURN_END]")
    except WebSocketDisconnect:
        print("Client disconnected from video generation session.")
    except Exception as e:
        print(f"Error in generate-video: {e}")
        try:
            await websocket.send_json({"type": "error", "message": str(e)})
            await websocket.close()
        except:
            pass

