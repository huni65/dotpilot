from typing import List

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel

from backend import core

router = APIRouter(prefix="/api/git", tags=["git"])

PREVIEW_IMG_MIME = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
}

class PushRequest(BaseModel):
    files: List[str]
    message: str

class SecretCheckRequest(BaseModel):
    files: List[str]

@router.get("/status")
def api_git_status():
    repo = core.get_repo_dir()
    if not (repo / ".git").is_dir():
        raise HTTPException(status_code=404, detail="Git репозиторий не найден")
    return {"files": core.parse_git_status(repo)}

@router.get("/diff")
def api_git_diff(path: str = Query(...)):
    repo = core.get_repo_dir()
    target = core.resolve_repo_file(path)

    if target.is_file() and target.stat().st_size > 400_000:
        size_mb = target.stat().st_size / (1024 * 1024)
        return {"path": path, "binary": True, "diff": f"[Крупный или бинарный файл: {size_mb:.2f} МБ — предпросмотр текста пропущен]"}

    if target.is_file():
        with open(target, "rb") as f:
            if b"\x00" in f.read(1024):
                return {"path": path, "binary": True, "diff": "[Бинарный файл — текстовый diff недоступен]"}

    staged = core.run_cmd(["git", "diff", "--cached", "--", path], cwd=repo)["out"]
    unstaged = core.run_cmd(["git", "diff", "--", path], cwd=repo)["out"]
    combined = "\n".join(part for part in (staged.strip(), unstaged.strip()) if part)

    if not combined and target.is_file():
        text = target.read_text(encoding="utf-8", errors="replace")
        lines = text.splitlines()[:250]
        combined = "+++ Новый/текущий файл (" + path + ")\n" + "\n".join(f"+{ln}" for ln in lines)
    elif not combined and not target.exists():
        combined = f"--- Файл удалён с диска: {path}"

    return {"path": path, "binary": False, "diff": combined}

@router.get("/raw")
def api_git_raw(path: str = Query(...)):
    target = core.resolve_repo_file(path)
    ext = target.suffix.lower()
    if ext not in PREVIEW_IMG_MIME:
        raise HTTPException(status_code=400, detail="Unsupported preview format")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    if target.stat().st_size > 15 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image too large for preview")
    headers = {}
    if ext == ".svg":
        headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    return Response(content=target.read_bytes(), media_type=PREVIEW_IMG_MIME[ext], headers=headers)

@router.post("/check-secrets")
def api_check_secrets(req: SecretCheckRequest):
    return {"warnings": core.scan_file_secrets(req.files)}

@router.post("/push")
def api_git_push(req: PushRequest):
    repo = core.get_repo_dir()
    if not req.files:
        raise HTTPException(status_code=400, detail="Выбери хотя бы один файл")
    msg = req.message.strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Введи сообщение коммита")

    for rel in req.files:
        core.resolve_repo_file(rel)

    add_res = core.run_cmd(["git", "add", "-A", "--", *req.files], cwd=repo)
    if add_res["code"] != 0:
        core.log_action("GIT_ADD", add_res["err"], "error")
        raise HTTPException(status_code=500, detail=add_res["err"] or "Ошибка git add")

    if core.run_cmd(["git", "diff", "--cached", "--quiet"], cwd=repo)["code"] == 0:
        raise HTTPException(status_code=400, detail="В выбранных файлах нет новых изменений для коммита")

    commit_res = core.run_cmd(["git", "commit", "-m", msg], cwd=repo)
    if commit_res["code"] != 0:
        core.log_action("GIT_COMMIT", commit_res["err"] or commit_res["out"], "error")
        raise HTTPException(status_code=500, detail=commit_res["err"] or commit_res["out"])

    push_res = core.run_cmd(["git", "push"], cwd=repo, timeout=45)
    output_log = "\n".join(p for p in (commit_res["out"].strip(), push_res["out"].strip(), push_res["err"].strip()) if p)

    if push_res["code"] != 0:
        core.log_action("GIT_PUSH", f"{msg} — ОШИБКА: {push_res['err']}", "error")
        raise HTTPException(status_code=500, detail=output_log or "Ошибка git push")

    core.log_action("GIT_PUSH", f"Коммит '{msg}' ({len(req.files)} файл.)", "ok")
    return {"ok": True, "log": output_log}

@router.post("/pull")
def api_git_pull():
    repo = core.get_repo_dir()
    if not (repo / ".git").is_dir():
        raise HTTPException(status_code=404, detail="Git репозиторий не найден")
    res = core.run_cmd(["git", "pull", "--ff-only"], cwd=repo, timeout=45)
    output_log = "\n".join(p for p in (res["out"].strip(), res["err"].strip()) if p) or "Готово."
    if res["code"] != 0:
        core.log_action("GIT_PULL", f"ОШИБКА: {output_log}", "error")
        raise HTTPException(status_code=409, detail=output_log)
    core.log_action("GIT_PULL", output_log.splitlines()[0][:140], "ok")
    return {"ok": True, "output": output_log}

@router.get("/remote-status")
def api_git_remote_status():
    repo = core.get_repo_dir()
    if not (repo / ".git").is_dir():
        return {"ok": False, "ahead": 0, "behind": 0}
    core.run_cmd(["git", "fetch", "--quiet"], cwd=repo, timeout=8)
    rc = core.run_cmd(["git", "rev-list", "--left-right", "--count", "HEAD...@{u}"], cwd=repo, timeout=5)
    if rc["code"] != 0:
        return {"ok": False, "ahead": 0, "behind": 0}
    parts = rc["out"].strip().split()
    if len(parts) != 2:
        return {"ok": False, "ahead": 0, "behind": 0}
    return {"ok": True, "ahead": int(parts[0]), "behind": int(parts[1])}
