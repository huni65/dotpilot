import hmac
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from backend import core
from backend.routers import converters, files, git, packages, system, tracking

core.init_db()

app = FastAPI(title="DotPilot API", version="2.2.0")

ALLOWED_HOSTS = {"127.0.0.1", "localhost", "::1", "testserver"}
UNSAFE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

LOCKED_HTML = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>DotPilot — Locked</title>
<style>body{background:#000;color:#f2f2f2;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.box{background:#070b0e;border:1px solid #1b2127;border-radius:12px;padding:28px 32px;max-width:440px}
h1{font-size:18px;margin:0 0 10px;color:#299ff4}p{margin:0;color:#8e969f;line-height:1.5;font-size:14px}
code{color:#cad2da;background:#0d1115;padding:2px 6px;border-radius:5px}</style></head>
<body><div class="box"><h1>Session token required</h1>
<p>Open the launch URL with <code>?token=...</code> printed by <code>dotpilot</code> in your terminal.</p></div></body></html>"""

@app.middleware("http")
async def security_middleware(request: Request, call_next):
    raw_host = request.headers.get("host", "")
    hostname = urlsplit(f"//{raw_host}").hostname if raw_host else None
    if not hostname or hostname.lower() not in ALLOWED_HOSTS:
        return JSONResponse({"detail": "Invalid Host header"}, status_code=403)

    path = request.url.path
    if path.startswith("/static/"):
        return await call_next(request)

    if path == "/" and "token" in request.query_params:
        provided = request.query_params.get("token", "")
        if not hmac.compare_digest(provided, core.SESSION_TOKEN):
            return HTMLResponse(LOCKED_HTML, status_code=401)
        resp = RedirectResponse("/", status_code=303)
        resp.set_cookie("dotpilot_session", core.SESSION_TOKEN, httponly=True, samesite="strict", path="/")
        resp.set_cookie("dotpilot_csrf", core.get_csrf_token(), httponly=False, samesite="strict", path="/")
        return resp

    cookie_tok = request.cookies.get("dotpilot_session", "")
    authed = bool(cookie_tok) and hmac.compare_digest(cookie_tok, core.SESSION_TOKEN)

    if not authed:
        if path == "/":
            return HTMLResponse(LOCKED_HTML, status_code=401)
        return JSONResponse({"detail": "Unauthorized: open DotPilot via the tokenized launch URL"}, status_code=401)

    if request.method in UNSAFE_METHODS:
        origin = request.headers.get("origin")
        if origin is not None:
            o = urlsplit(origin)
            o_host = (o.hostname or "").lower()
            req_port = request.url.port
            if o_host not in ALLOWED_HOSTS or (o.port is not None and req_port is not None and o.port != req_port):
                return JSONResponse({"detail": "Cross-origin request blocked"}, status_code=403)
        csrf_hdr = request.headers.get("x-dotpilot-token", "")
        if not csrf_hdr or not hmac.compare_digest(csrf_hdr, core.get_csrf_token()):
            return JSONResponse({"detail": "Missing or invalid CSRF token"}, status_code=403)

    return await call_next(request)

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
