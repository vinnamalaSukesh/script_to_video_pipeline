from fastapi import APIRouter

from .image_generator import router as image_router
from .script_generator import router as script_router
from .video_generator import router as video_router
router = APIRouter()

router.include_router(script_router)
router.include_router(image_router)
router.include_router(video_router)
