from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend import core
from backend.routers import converters, files, git, packages, system, tracking

core.init_db()

app = FastAPI(title="DotPilot API", version="2.1.0")

app.include_router(system.router)
app.include_router(git.router)
app.include_router(converters.router)
app.include_router(packages.router)
app.include_router(tracking.router)
app.include_router(files.router)

@app.get("/")
def serve_index():
    index_file = core.FRONTEND_DIR / "index.html"
    if not index_file.exists():
        return {"message": "DotPilot API is running"}
    return FileResponse(index_file)

if core.FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(core.FRONTEND_DIR)), name="static")
