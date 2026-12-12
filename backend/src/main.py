from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI

from src.theatre_lookup import lookup_theatres

from .api.routes import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    lookup_theatres.open_pool()
    yield
    lookup_theatres.close_pool()

app = FastAPI(lifespan=lifespan)

# deployment debugging
frontend_dir = Path(__file__).parents[2] / "frontend"

app.include_router(router)
app.frontend("/", directory=frontend_dir)