import uvicorn 
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from langchain_groq import ChatGroq
from routes.router import router

load_dotenv()

@asynccontextmanager
async def lifespan(app: FastAPI):
    model = ChatGroq(
        model="llama-3.1-8b-instant",
        temperature=0.7,
        streaming=True,
        api_key=os.getenv("GROQ_API_KEY")
    )
    app.state.model = model
    yield
    app.state.model = None

app = FastAPI(lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health_check():
    return {"status": "ok"}

app.include_router(router)
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)