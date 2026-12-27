import io
import json
import os
import re
import sqlite3
import subprocess
import zipfile
from datetime import datetime
from pathlib import Path
from typing import List, Optional, Tuple
from urllib.parse import quote

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.converters import (
    build_gost_outputs,
    clean_chat_content,
    convert_office_to_pdf,
    convert_pdf_tools,
    get_converter_status,
    load_zero246_palette,
    recolor_wallpaper,
)

BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"
DB_PATH = BASE_DIR / "dotpilot.db"
DEFAULT_REPO = Path.home() / ".local" / "share" / "dotfiles"

MAX_CHAT_BYTES = 50 * 1024 * 1024
MAX_MD_TOTAL_BYTES = 200 * 1024 * 1024

app = FastAPI(title="DotPilot API", version="2.0.0")

SECRET_PATTERNS = [
    ("API Key / Token / Password", re.compile(r'(?i)\b(api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|password|passwd|private[_-]?key)\s*[:=]\s*["\']?[^\s"\']{4,}')),
    ("Private Key Block", re.compile(r'-----BEGIN [A-Z ]*PRIVATE KEY-----')),
    ("VPN / Subscription URI", re.compile(r'\b(happ://crypt[^\s"\']*|(?:vless|vmess|trojan)://[^\s"\']+)')),
    ("HWID Identifier", re.compile(r'(?i)\bhwid\s*[:=]\s*["\']?[A-Za-z0-9_-]{6,}')),
]

STOW_TARGETS = [
    ("zsh", [".zshrc", ".p10k.zsh"]),
    ("kitty", [".config/kitty"]),
    ("fastfetch", [".config/fastfetch"]),
    ("micro", [".config/micro/settings.json", ".config/micro"]),
    ("wallpapers", ["Pictures/Wallaper"]),
    ("kwallet", [".config/kwalletrc"]),
    ("nano", [".nanorc"]),
    ("helium", [".config/helium-flags.conf"]),
]

SEED_TRACKED = [
    ("Zsh + Powerlevel10k", "~/.zshrc", "common/zsh/.zshrc", "Shell", "Основной конфиг оболочки и алиасы"),
    ("Kitty Terminal", "~/.config/kitty/kitty.conf", "common/kitty/.config/kitty/kitty.conf", "Terminal", "Базовый конфиг терминала + theme.conf"),
    ("Zero 246 Palette", "~/.config/kitty/theme.conf", "extras/zero-246/kitty-theme.conf", "Theme", "Палитра #000000 + #3890ff"),
    ("Fastfetch", "~/.config/fastfetch/config.jsonc", "common/fastfetch/.config/fastfetch/config.jsonc", "Terminal", "Компактный вывод инфы о системе"),
    ("LibreWolf Overrides", "~/.config/librewolf/librewolf/librewolf.overrides.cfg", "common/librewolf/librewolf.overrides.cfg", "Browser", "Отключены RFP и QUIC, BetterFox твики"),
    ("Helium Flags", "~/.config/helium-flags.conf", "common/helium/.config/helium-flags.conf", "Browser", "Wayland и отключение QUIC"),
    ("zapret2 Strategy", "/opt/zapret2/config", "extras/zapret2/strategy.conf", "System", "Личная стратегия обхода DPI"),
    ("Installer Script", "~/.local/share/dotfiles/install.sh", "install.sh", "System", "Главный установщик для ПК и ноута"),
]


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_db()
    try:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tracked_configs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                local_path TEXT NOT NULL,
                repo_path TEXT NOT NULL,
                category TEXT NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                details TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
        """)
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
            ("repo_path", str(DEFAULT_REPO)),
        )
        count = conn.execute("SELECT COUNT(*) FROM tracked_configs").fetchone()[0]
        if count == 0:
            now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            for name, lpath, rpath, cat, note in SEED_TRACKED:
                conn.execute(
                    "INSERT INTO tracked_configs (name, local_path, repo_path, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                    (name, lpath, rpath, cat, note, now),
                )
            conn.execute(
                "INSERT INTO history (action, details, status, created_at) VALUES (?, ?, ?, ?)",
                ("INIT", "Инициализирована база данных DotPilot", "ok", now),
            )
        conn.commit()
    finally:
        conn.close()


init_db()


def log_action(action: str, details: str, status: str = "ok") -> None:
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO history (action, details, status, created_at) VALUES (?, ?, ?, ?)",
            (action, details, status, datetime.now().strftime("%Y-%m-%d %H:%M:%S")),
        )
        conn.commit()
    finally:
        conn.close()


def get_repo_dir() -> Path:
    conn = get_db()
    try:
        row = conn.execute("SELECT value FROM settings WHERE key = 'repo_path'").fetchone()
        return Path(row["value"]).expanduser() if row else DEFAULT_REPO
    finally:
        conn.close()


def resolve_repo_file(rel_path: str) -> Path:
    base = get_repo_dir().resolve()
    target = (base / rel_path).resolve()
    if target != base and base not in target.parents:
        raise HTTPException(status_code=400, detail="Недопустимый путь к файлу")
    return target


def content_disposition(filename: str) -> str:
    ascii_fallback = re.sub(r"[^A-Za-z0-9._-]+", "_", filename).strip("_") or "download"
    encoded = quote(filename, safe="")
    return f'attachment; filename="{ascii_fallback}"; filename*=UTF-8\'\'{encoded}'


def run_cmd(cmd: List[str], cwd: Optional[Path] = None, timeout: int = 25) -> dict:
    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    try:
        res = subprocess.run(
            cmd,
            cwd=str(cwd) if cwd else None,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            env=env,
        )
        return {"code": res.returncode, "out": res.stdout, "err": res.stderr}
    except FileNotFoundError:
        return {"code": 127, "out": "", "err": f"Команда не найдена: {cmd[0]}"}
    except subprocess.TimeoutExpired:
        return {"code": 124, "out": "", "err": "Превышено время ожидания команды"}


def parse_git_status(repo: Path) -> List[dict]:
    res = run_cmd(["git", "status", "--porcelain=v1", "-z", "-uall"], cwd=repo)
    if res["code"] != 0:
        return []
    entries = res["out"].split("\0")
    items = []
    i = 0
    while i < len(entries):
        entry = entries[i]
        if not entry:
            i += 1
            continue
        xy = entry[:2]
        path = entry[3:]
        if xy[0] in ("R", "C") or xy[1] in ("R", "C"):
            i += 2
        else:
            i += 1
        if xy == "??":
            kind = "untracked"
        elif "D" in xy:
            kind = "deleted"
        elif "A" in xy:
            kind = "added"
        else:
            kind = "modified"
        items.append({"code": xy, "path": path, "kind": kind})
    return items


class PushRequest(BaseModel):
    files: List[str]
    message: str


class SecretCheckRequest(BaseModel):
    files: List[str]


class TrackedCreate(BaseModel):
    name: str
    local_path: str
    repo_path: str
    category: str = "System"
    note: str = ""


class PackageAddRequest(BaseModel):
    package: str
    target: str


class RepoSettingRequest(BaseModel):
    repo_path: str


@app.get("/")
def serve_index():
    index_file = FRONTEND_DIR / "index.html"
    if not index_file.exists():
        return {"message": "DotPilot API работает! Загрузи frontend/."}
    return FileResponse(index_file)


@app.get("/api/overview")
def api_overview():
    repo = get_repo_dir()
    repo_ok = (repo / ".git").is_dir()

    branch = "—"
    remote = "—"
    last_commit = "—"
    changes = []

    if repo_ok:
        b = run_cmd(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=repo)
        if b["code"] == 0:
            branch = b["out"].strip()
        r = run_cmd(["git", "remote", "get-url", "origin"], cwd=repo)
        if r["code"] == 0:
            remote = r["out"].strip()
        lc = run_cmd(["git", "log", "-1", "--pretty=format:%h — %s (%cr)"], cwd=repo)
        if lc["code"] == 0:
            last_commit = lc["out"].strip()
        changes = parse_git_status(repo)

    home = Path.home()
    stow_status = []
    for mod, rel_targets in STOW_TARGETS:
        linked = False
        exists_plain = False
        checked_path = f"~/{rel_targets[0]}"
        for rel in rel_targets:
            p = home / rel
            if p.is_symlink():
                if str(repo.resolve()) in str(p.resolve()):
                    linked = True
                    checked_path = f"~/{rel}"
                    break
            elif p.exists():
                exists_plain = True
        state = "linked" if linked else ("plain" if exists_plain else "missing")
        stow_status.append({"module": mod, "path": checked_path, "state": state})

    scheme = run_cmd(["kreadconfig6", "--file", "kdeglobals", "--group", "General", "--key", "ColorScheme"])
    kde_scheme = scheme["out"].strip() if scheme["code"] == 0 and scheme["out"].strip() else "Не определена"

    kitty_theme_active = (home / ".config" / "kitty" / "theme.conf").exists()

    tools = {
        "helium_update": (home / ".local" / "bin" / "helium-update").exists(),
        "zapret_update": (home / ".local" / "bin" / "zapret-update").exists(),
        "hpwnr": run_cmd(["which", "hpwnr"])["code"] == 0,
        "arch_icon": (home / ".local" / "share" / "icons" / "arch-zero-246.svg").exists(),
    }

    z_state = run_cmd(["systemctl", "is-active", "zapret2"])["out"].strip()
    sr_state = run_cmd(["systemctl", "is-active", "systemd-resolved"])["out"].strip()
    dot_conf = Path("/etc/systemd/resolved.conf.d/dot.conf")
    dot_mode = "off"
    if sr_state == "active" and dot_conf.is_file():
        dtxt = dot_conf.read_text(encoding="utf-8", errors="replace")
        if "DNSOverTLS=yes" in dtxt:
            dot_mode = "yes"
        elif "DNSOverTLS=opportunistic" in dtxt:
            dot_mode = "opportunistic"
        else:
            dot_mode = "resolved"
    elif sr_state == "active":
        dot_mode = "resolved"
    services = {"zapret2": z_state == "active", "dot": dot_mode}

    return {
        "repo_path": str(repo),
        "repo_ok": repo_ok,
        "branch": branch,
        "remote": remote,
        "last_commit": last_commit,
        "changes_count": len(changes),
        "kde_scheme": kde_scheme,
        "kitty_zero_246": kitty_theme_active,
        "stow": stow_status,
        "tools": tools,
        "converters": get_converter_status(),
        "services": services,
    }


@app.get("/api/converters/status")
def api_converters_status():
    return get_converter_status()


@app.post("/api/convert/chat/preview")
async def api_convert_chat_preview(
    file: UploadFile = File(...),
    fmt: str = Form("auto"),
    strip_thoughts: bool = Form(True),
    include_system: bool = Form(False),
    chunk_kb: int = Form(400),
):
    raw = await file.read()
    if len(raw) > MAX_CHAT_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 50 МБ")
    res = clean_chat_content(raw, fmt=fmt, strip_thoughts=strip_thoughts, include_system=include_system, chunk_kb=chunk_kb)
    res.pop("full_text", None)
    res.pop("parts", None)
    return res


@app.post("/api/convert/chat/download")
async def api_convert_chat_download(
    file: UploadFile = File(...),
    fmt: str = Form("auto"),
    strip_thoughts: bool = Form(True),
    include_system: bool = Form(False),
    chunk_kb: int = Form(400),
):
    raw = await file.read()
    if len(raw) > MAX_CHAT_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 50 МБ")
    res = clean_chat_content(raw, fmt=fmt, strip_thoughts=strip_thoughts, include_system=include_system, chunk_kb=chunk_kb)
    stem = Path(file.filename or "chat").stem
    stem = re.sub(r'[\\/:*?"<>|]+', "_", stem).strip() or "chat"

    if res["parts_count"] <= 1:
        out_name = f"{stem}_clean.txt"
        log_action("CONV_CHAT", f"{file.filename} ({res['format_label']}) -> {out_name} (-{res['saved_pct']}%)")
        return Response(
            content=res["full_text"].encode("utf-8"),
            media_type="text/plain; charset=utf-8",
            headers={"Content-Disposition": content_disposition(out_name)},
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("full_clean.txt", res["full_text"].encode("utf-8"))
        for idx, part in enumerate(res["parts"], 1):
            zf.writestr(f"part_{idx}.txt", part.encode("utf-8"))
    out_name = f"{stem}_clean_{res['parts_count']}parts.zip"
    log_action("CONV_CHAT", f"{file.filename} ({res['format_label']}) -> {res['parts_count']} частей (-{res['saved_pct']}%)")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": content_disposition(out_name)},
    )


@app.post("/api/convert/md/download")
async def api_convert_md_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
    output_mode: str = Form("docx"),
    strip_hr: bool = Form(True),
    body_font_pt: float = Form(14.0),
    line_spacing: float = Form(1.5),
    code_font_pt: float = Form(10.0),
    max_img_cm: float = Form(15.5),
):
    if output_mode not in ("docx", "pdf", "both"):
        raise HTTPException(status_code=400, detail="Неверный формат вывода")

    parsed_paths: List[str] = []
    if rel_paths:
        try:
            parsed_paths = json.loads(rel_paths)
        except Exception:
            parsed_paths = []

    loaded: List[Tuple[str, bytes]] = []
    total_size = 0
    for idx, uf in enumerate(files):
        data = await uf.read()
        total_size += len(data)
        if total_size > MAX_MD_TOTAL_BYTES:
            raise HTTPException(status_code=413, detail="Общий размер файлов превышает 100 МБ")
        rp = parsed_paths[idx] if idx < len(parsed_paths) and isinstance(parsed_paths[idx], str) else (uf.filename or "document.md")
        loaded.append((rp, data))

    try:
        results, warnings = build_gost_outputs(
            loaded,
            output_mode=output_mode,
            strip_hr=strip_hr,
            body_font_pt=max(9.0, min(18.0, body_font_pt)),
            line_spacing=max(1.0, min(2.0, line_spacing)),
            code_font_pt=max(7.0, min(14.0, code_font_pt)),
            max_img_cm=max(6.0, min(16.5, max_img_cm)),
        )
    except RuntimeError as e:
        log_action("CONV_MD", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))

    warn_hdr = quote(json.dumps(warnings, ensure_ascii=False), safe="")

    if len(results) == 1:
        out_name, out_bytes = results[0]
        media = "application/pdf" if out_name.endswith(".pdf") else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        log_action("CONV_MD", f"Собран {out_name}" + (f" (предупреждений: {len(warnings)})" if warnings else ""))
        return Response(
            content=out_bytes,
            media_type=media,
            headers={
                "Content-Disposition": content_disposition(out_name),
                "X-Dotpilot-Warnings": warn_hdr,
            },
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in results:
            zf.writestr(name, data)
    out_name = "gost_documents.zip"
    log_action("CONV_MD", f"Собрано файлов: {len(results)} -> {out_name}")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={
            "Content-Disposition": content_disposition(out_name),
            "X-Dotpilot-Warnings": warn_hdr,
        },
    )


@app.post("/api/settings/repo")
def api_set_repo(req: RepoSettingRequest):
    p = Path(req.repo_path).expanduser()
    if not (p / ".git").is_dir():
        raise HTTPException(status_code=400, detail="В указанной папке нет .git репозитория")
    conn = get_db()
    try:
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", ("repo_path", str(p)))
        conn.commit()
    finally:
        conn.close()
    log_action("SETTINGS", f"Изменён путь репозитория: {p}")
    return {"ok": True, "repo_path": str(p)}


@app.get("/api/git/status")
def api_git_status():
    repo = get_repo_dir()
    if not (repo / ".git").is_dir():
        raise HTTPException(status_code=404, detail="Git репозиторий не найден")
    return {"files": parse_git_status(repo)}


@app.get("/api/git/diff")
def api_git_diff(path: str = Query(...)):
    repo = get_repo_dir()
    target = resolve_repo_file(path)

    if target.is_file() and target.stat().st_size > 400_000:
        size_mb = target.stat().st_size / (1024 * 1024)
        return {"path": path, "binary": True, "diff": f"[Крупный или бинарный файл: {size_mb:.2f} МБ — предпросмотр текста пропущен]"}

    if target.is_file():
        with open(target, "rb") as f:
            if b"\x00" in f.read(1024):
                return {"path": path, "binary": True, "diff": "[Бинарный файл — текстовый diff недоступен]"}

    staged = run_cmd(["git", "diff", "--cached", "--", path], cwd=repo)["out"]
    unstaged = run_cmd(["git", "diff", "--", path], cwd=repo)["out"]
    combined = "\n".join(part for part in (staged.strip(), unstaged.strip()) if part)

    if not combined and target.is_file():
        text = target.read_text(encoding="utf-8", errors="replace")
        lines = text.splitlines()[:250]
        combined = "+++ Новый/текущий файл (" + path + ")\n" + "\n".join(f"+{ln}" for ln in lines)
    elif not combined and not target.exists():
        combined = f"--- Файл удалён с диска: {path}"

    return {"path": path, "binary": False, "diff": combined}


@app.post("/api/git/check-secrets")
def api_check_secrets(req: SecretCheckRequest):
    warnings = []
    for rel in req.files:
        try:
            target = resolve_repo_file(rel)
        except HTTPException:
            continue
        if not target.is_file() or target.stat().st_size > 512_000:
            continue
        with open(target, "rb") as f:
            if b"\x00" in f.read(1024):
                continue
        text = target.read_text(encoding="utf-8", errors="replace")
        for idx, line in enumerate(text.splitlines(), start=1):
            for label, rx in SECRET_PATTERNS:
                if rx.search(line):
                    warnings.append({"file": rel, "line": idx, "type": label})
                    break
    return {"warnings": warnings}


@app.post("/api/git/push")
def api_git_push(req: PushRequest):
    repo = get_repo_dir()
    if not req.files:
        raise HTTPException(status_code=400, detail="Выбери хотя бы один файл")
    msg = req.message.strip()
    if not msg:
        raise HTTPException(status_code=400, detail="Введи сообщение коммита")

    for rel in req.files:
        resolve_repo_file(rel)

    add_res = run_cmd(["git", "add", "-A", "--", *req.files], cwd=repo)
    if add_res["code"] != 0:
        log_action("GIT_ADD", add_res["err"], "error")
        raise HTTPException(status_code=500, detail=add_res["err"] or "Ошибка git add")

    diff_check = run_cmd(["git", "diff", "--cached", "--quiet"], cwd=repo)
    if diff_check["code"] == 0:
        raise HTTPException(status_code=400, detail="В выбранных файлах нет новых изменений для коммита")

    commit_res = run_cmd(["git", "commit", "-m", msg], cwd=repo)
    if commit_res["code"] != 0:
        log_action("GIT_COMMIT", commit_res["err"] or commit_res["out"], "error")
        raise HTTPException(status_code=500, detail=commit_res["err"] or commit_res["out"])

    push_res = run_cmd(["git", "push"], cwd=repo, timeout=45)
    output_log = "\n".join(p for p in (commit_res["out"].strip(), push_res["out"].strip(), push_res["err"].strip()) if p)

    if push_res["code"] != 0:
        log_action("GIT_PUSH", f"{msg} — ОШИБКА: {push_res['err']}", "error")
        raise HTTPException(status_code=500, detail=output_log or "Ошибка git push")

    log_action("GIT_PUSH", f"Коммит '{msg}' ({len(req.files)} файл.)", "ok")
    return {"ok": True, "log": output_log}


@app.post("/api/scripts/check-syntax")
def api_check_syntax():
    repo = get_repo_dir()
    scripts = [
        "install.sh",
        "extras/scripts/zapret-update",
        "extras/scripts/helium-update",
        "extras/scripts/throne-update",
        "extras/scripts/hpwnr-update",
        "extras/zero-246/apply-zero-246.sh",
    ]
    existing = [s for s in scripts if (repo / s).is_file()]
    if not existing:
        return {"ok": False, "output": "Скрипты не найдены"}
    res = run_cmd(["bash", "-n", *existing], cwd=repo)
    ok = res["code"] == 0
    log_action("SYNTAX_CHECK", f"Проверка {len(existing)} скриптов: {'OK' if ok else res['err']}", "ok" if ok else "error")
    return {"ok": ok, "scripts": existing, "output": res["err"] if not ok else "Все скрипты прошли проверку bash -n без ошибок!"}

@app.post("/api/theme/apply")
def api_apply_theme():
    repo = get_repo_dir()
    script = repo / "extras" / "zero-246" / "apply-zero-246.sh"
    if not script.is_file():
        raise HTTPException(status_code=404, detail=f"Скрипт не найден: {script}")

    res = run_cmd(["bash", str(script)], cwd=script.parent, timeout=45)
    if res["code"] != 0:
        err_msg = (res["err"] or res["out"] or "Ошибка запуска apply-zero-246.sh").strip()
        log_action("THEME_APPLY", err_msg, "error")
        raise HTTPException(status_code=500, detail=err_msg)

    icon_cache = Path.home() / ".cache" / "icon-cache.kcache"
    if icon_cache.exists():
        try:
            icon_cache.unlink()
        except OSError:
            pass

    restarted_shell = False
    ps_active = run_cmd(["systemctl", "--user", "is-active", "--quiet", "plasma-plasmashell.service"])
    if ps_active["code"] == 0:
        ps_res = run_cmd(["systemctl", "--user", "restart", "plasma-plasmashell.service"], timeout=20)
        restarted_shell = ps_res["code"] == 0

    msg = (res["out"] or "Zero 246 применён.").strip()
    if restarted_shell:
        msg += "\nПанель Plasma перезапущена (иконка Arch обновлена)."
    log_action("THEME_APPLY", "Применена тема Zero 246" + (" + перезапуск панели" if restarted_shell else ""), "ok")
    return {"ok": True, "restarted_shell": restarted_shell, "output": msg}


def read_pkg_file(path: Path) -> set:
    if not path.is_file():
        return set()
    pkgs = set()
    for ln in path.read_text(encoding="utf-8", errors="replace").splitlines():
        s = ln.strip()
        if s and not s.startswith("#"):
            pkgs.add(s)
    return pkgs


@app.get("/api/packages")
def api_packages():
    repo = get_repo_dir()
    common_set = read_pkg_file(repo / "common" / "packages-common.txt")
    extra_set = read_pkg_file(repo / "common" / "packages-extra.txt")
    desktop_set = read_pkg_file(repo / "desktop" / "packages-desktop.txt")
    laptop_set = read_pkg_file(repo / "laptop" / "packages-laptop.txt")
    flatpak_repo_set = read_pkg_file(repo / "common" / "packages-flatpak.txt")

    all_repo_native = common_set | extra_set | desktop_set | laptop_set

    exp_res = run_cmd(["pacman", "-Qqe"])
    for_res = run_cmd(["pacman", "-Qqm"])
    all_res = run_cmd(["pacman", "-Qq"])

    explicit_all = set(exp_res["out"].split()) if exp_res["code"] == 0 else set()
    foreign_all = set(for_res["out"].split()) if for_res["code"] == 0 else set()
    installed_all = set(all_res["out"].split()) if all_res["code"] == 0 else set()

    explicit_native = explicit_all - foreign_all
    missing_from_repo = sorted(explicit_native - all_repo_native)
    not_installed_from_repo = sorted((common_set | extra_set) - installed_all)

    fp_res = run_cmd(["flatpak", "list", "--app", "--columns=application"])
    flatpak_installed = set(fp_res["out"].split()) if fp_res["code"] == 0 else set()
    flatpak_missing = sorted(flatpak_installed - flatpak_repo_set)

    not_installed_detailed = []
    for p in sorted(common_set - installed_all):
        not_installed_detailed.append({"package": p, "target": "common"})
    for p in sorted(extra_set - installed_all):
        if p not in common_set:
            not_installed_detailed.append({"package": p, "target": "extra"})
    for p in sorted(flatpak_repo_set - flatpak_installed):
        not_installed_detailed.append({"package": p, "target": "flatpak"})

    return {
        "counts": {
            "total_pacman": len(installed_all),
            "explicit_native": len(explicit_native),
            "foreign_aur": len(foreign_all),
            "flatpak": len(flatpak_installed),
            "repo_common": len(common_set),
            "repo_extra": len(extra_set),
        },
        "missing_from_repo": missing_from_repo,
        "not_installed_from_repo": not_installed_from_repo,
        "foreign_packages": sorted(foreign_all),
        "flatpak_installed": sorted(flatpak_installed),
        "flatpak_missing_from_repo": flatpak_missing,
        "not_installed_detailed": not_installed_detailed,
    }


@app.post("/api/packages/add")
def api_packages_add(req: PackageAddRequest):
    pkg = req.package.strip()
    if not pkg or not re.match(r"^[A-Za-z0-9@._+-]+$", pkg):
        raise HTTPException(status_code=400, detail="Некорректное имя пакета")

    targets = {
        "common": "common/packages-common.txt",
        "extra": "common/packages-extra.txt",
        "flatpak": "common/packages-flatpak.txt",
    }
    if req.target not in targets:
        raise HTTPException(status_code=400, detail="Неизвестный целевой файл")

    file_path = resolve_repo_file(targets[req.target])
    existing = read_pkg_file(file_path)
    existing.add(pkg)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_text("\n".join(sorted(existing)) + "\n", encoding="utf-8")

    log_action("PKG_ADD", f"Пакет '{pkg}' добавлен в {targets[req.target]}")
    return {"ok": True, "file": targets[req.target]}


@app.get("/api/tracked")
def api_get_tracked():
    conn = get_db()
    try:
        rows = conn.execute("SELECT * FROM tracked_configs ORDER BY category, id").fetchall()
        items = []
        for r in rows:
            item = dict(r)
            lp = Path(item["local_path"]).expanduser()
            item["exists_local"] = lp.exists()
            item["is_symlink"] = lp.is_symlink()
            items.append(item)
        return {"items": items}
    finally:
        conn.close()


@app.post("/api/tracked")
def api_add_tracked(req: TrackedCreate):
    conn = get_db()
    try:
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO tracked_configs (name, local_path, repo_path, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (req.name.strip(), req.local_path.strip(), req.repo_path.strip(), req.category.strip(), req.note.strip(), now),
        )
        conn.commit()
    finally:
        conn.close()
    log_action("TRACK_ADD", f"Добавлен конфиг '{req.name}' в БД")
    return {"ok": True}


@app.delete("/api/tracked/{item_id}")
def api_delete_tracked(item_id: int):
    conn = get_db()
    try:
        conn.execute("DELETE FROM tracked_configs WHERE id = ?", (item_id,))
        conn.commit()
    finally:
        conn.close()
    log_action("TRACK_DEL", f"Удалена запись #{item_id} из отслеживаемых")
    return {"ok": True}


@app.get("/api/history")
def api_history():
    conn = get_db()
    try:
        rows = conn.execute("SELECT * FROM history ORDER BY id DESC LIMIT 40").fetchall()
        return {"items": [dict(r) for r in rows]}
    finally:
        conn.close()


@app.post("/api/git/pull")
def api_git_pull():
    repo = get_repo_dir()
    if not (repo / ".git").is_dir():
        raise HTTPException(status_code=404, detail="Git репозиторий не найден")

    res = run_cmd(["git", "pull", "--ff-only"], cwd=repo, timeout=45)
    output_log = "\n".join(p for p in (res["out"].strip(), res["err"].strip()) if p) or "Готово."
    if res["code"] != 0:
        log_action("GIT_PULL", f"ОШИБКА: {output_log}", "error")
        raise HTTPException(status_code=409, detail=output_log)

    log_action("GIT_PULL", output_log.splitlines()[0][:140], "ok")
    return {"ok": True, "output": output_log}

MAX_WALLPAPER_BYTES = 40 * 1024 * 1024

MAX_OFFICE_TOTAL_BYTES = 200 * 1024 * 1024

@app.post("/api/convert/office/download")
async def api_convert_office_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
):
    parsed_paths: List[str] = []
    if rel_paths:
        try:
            parsed_paths = json.loads(rel_paths)
        except Exception:
            parsed_paths = []

    loaded: List[Tuple[str, bytes]] = []
    total_size = 0
    for idx, uf in enumerate(files):
        data = await uf.read()
        total_size += len(data)
        if total_size > MAX_OFFICE_TOTAL_BYTES:
            raise HTTPException(status_code=413, detail="Общий размер файлов превышает 200 МБ")
        rp = parsed_paths[idx] if idx < len(parsed_paths) and isinstance(parsed_paths[idx], str) else (uf.filename or "document.docx")
        loaded.append((rp, data))

    try:
        results, warnings = convert_office_to_pdf(loaded)
    except RuntimeError as e:
        log_action("CONV_PDF", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))

    warn_hdr = quote(json.dumps(warnings, ensure_ascii=False), safe="")
    if len(results) == 1:
        out_name, out_bytes = results[0]
        log_action("CONV_PDF", f"Сконвертирован {out_name}")
        return Response(
            content=out_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": content_disposition(out_name), "X-Dotpilot-Warnings": warn_hdr},
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in results:
            zf.writestr(name, data)
    out_name = f"converted_pdfs_{len(results)}.zip"
    log_action("CONV_PDF", f"Пакетная конвертация в PDF: {len(results)} файл.")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": content_disposition(out_name), "X-Dotpilot-Warnings": warn_hdr},
    )

@app.post("/api/convert/wallpaper/preview")
async def api_convert_wallpaper_preview(
    file: UploadFile = File(...),
    mode: str = Form("smooth"),
    preset: str = Form("cool"),
    strength: float = Form(0.85),
    smoothness: float = Form(0.10),
    darkness: float = Form(0.0),
):
    raw = await file.read()
    if len(raw) > MAX_WALLPAPER_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 40 МБ")
    try:
        pal = load_zero246_palette(get_repo_dir())
        out_bytes, media, _ = recolor_wallpaper(
            raw, pal, mode=mode, preset=preset,
            strength=strength, smoothness=smoothness, darkness=darkness, preview=True,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=503, detail=str(e))
    return Response(content=out_bytes, media_type=media)

@app.post("/api/convert/wallpaper/download")
async def api_convert_wallpaper_download(
    file: UploadFile = File(...),
    mode: str = Form("smooth"),
    preset: str = Form("cool"),
    strength: float = Form(0.85),
    smoothness: float = Form(0.10),
    darkness: float = Form(0.0),
):
    raw = await file.read()
    if len(raw) > MAX_WALLPAPER_BYTES:
        raise HTTPException(status_code=413, detail="Файл больше 40 МБ")
    try:
        pal = load_zero246_palette(get_repo_dir())
        out_bytes, media, ext = recolor_wallpaper(
            raw, pal, mode=mode, preset=preset,
            strength=strength, smoothness=smoothness, darkness=darkness, preview=False,
        )
    except RuntimeError as e:
        log_action("CONV_WP", str(e), "error")
        raise HTTPException(status_code=503, detail=str(e))
    stem = re.sub(r'[\\/:*?"<>|]+', "_", Path(file.filename or "wallpaper").stem).strip() or "wallpaper"
    out_name = f"{stem}_zero246.{ext}"
    log_action("CONV_WP", f"{file.filename} ({mode}/{preset}) -> {out_name}")
    return Response(
        content=out_bytes,
        media_type=media,
        headers={"Content-Disposition": content_disposition(out_name)},
    )

@app.post("/api/packages/remove")
def api_packages_remove(req: PackageAddRequest):
    pkg = req.package.strip()
    targets = {
        "common": "common/packages-common.txt",
        "extra": "common/packages-extra.txt",
        "flatpak": "common/packages-flatpak.txt",
    }
    if req.target not in targets:
        raise HTTPException(status_code=400, detail="Неизвестный целевой файл")
    file_path = resolve_repo_file(targets[req.target])
    existing = read_pkg_file(file_path)
    if pkg not in existing:
        raise HTTPException(status_code=404, detail="Пакет не найден в файле")
    existing.discard(pkg)
    file_path.write_text(("\n".join(sorted(existing)) + "\n") if existing else "", encoding="utf-8")
    log_action("PKG_DEL", f"Пакет '{pkg}' удалён из {targets[req.target]}")
    return {"ok": True, "file": targets[req.target]}

@app.get("/api/git/remote-status")
def api_git_remote_status():
    repo = get_repo_dir()
    if not (repo / ".git").is_dir():
        return {"ok": False, "ahead": 0, "behind": 0}
    run_cmd(["git", "fetch", "--quiet"], cwd=repo, timeout=8)
    rc = run_cmd(["git", "rev-list", "--left-right", "--count", "HEAD...@{u}"], cwd=repo, timeout=5)
    if rc["code"] != 0:
        return {"ok": False, "ahead": 0, "behind": 0}
    parts = rc["out"].strip().split()
    if len(parts) != 2:
        return {"ok": False, "ahead": 0, "behind": 0}
    return {"ok": True, "ahead": int(parts[0]), "behind": int(parts[1])}

@app.delete("/api/history")
def api_clear_history():
    conn = get_db()
    try:
        conn.execute("DELETE FROM history")
        conn.commit()
    finally:
        conn.close()
    return {"ok": True}

@app.post("/api/convert/pdf/download")
async def api_convert_pdf_download(
    files: List[UploadFile] = File(...),
    rel_paths: Optional[str] = Form(None),
    action: str = Form("to_docx"),
    pages: str = Form(""),
    quality: str = Form("medium"),
):
    parsed_paths: List[str] = []
    if rel_paths:
        try:
            parsed_paths = json.loads(rel_paths)
        except Exception:
            parsed_paths = []

    loaded: List[Tuple[str, bytes]] = []
    total_size = 0
    for idx, uf in enumerate(files):
        data = await uf.read()
        total_size += len(data)
        if total_size > 200 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Общий размер файлов превышает 200 МБ")
        rp = parsed_paths[idx] if idx < len(parsed_paths) and isinstance(parsed_paths[idx], str) else (uf.filename or "file.pdf")
        loaded.append((rp, data))

    try:
        results, warnings = convert_pdf_tools(loaded, action=action, pages=pages, quality=quality)
    except RuntimeError as e:
        log_action("PDF_TOOL", f"{action}: {e}", "error")
        raise HTTPException(status_code=400, detail=str(e))

    warn_hdr = quote(json.dumps(warnings, ensure_ascii=False), safe="")
    if len(results) == 1:
        out_name, out_bytes = results[0]
        ext = Path(out_name).suffix.lower()
        media_map = {
            ".pdf": "application/pdf",
            ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".bmp": "image/bmp",
        }
        log_action("PDF_TOOL", f"{action} -> {out_name}")
        return Response(
            content=out_bytes,
            media_type=media_map.get(ext, "application/octet-stream"),
            headers={"Content-Disposition": content_disposition(out_name), "X-Dotpilot-Warnings": warn_hdr},
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in results:
            zf.writestr(name, data)
    out_name = f"pdf_tools_{action}_{len(results)}.zip"
    log_action("PDF_TOOL", f"{action}: {len(results)} файл.")
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": content_disposition(out_name), "X-Dotpilot-Warnings": warn_hdr},
    )

PREVIEW_IMG_MIME = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".bmp": "image/bmp",
    ".svg": "image/svg+xml",
}

@app.get("/api/git/raw")
def api_git_raw(path: str = Query(...)):
    target = resolve_repo_file(path)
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

if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")
