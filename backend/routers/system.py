from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend import core
from backend.converters import get_converter_status

router = APIRouter(tags=["system"])

class RepoSettingRequest(BaseModel):
    repo_path: str

@router.get("/api/overview")
def api_overview():
    repo = core.get_repo_dir()
    repo_ok = (repo / ".git").is_dir()

    branch = "—"
    remote = "—"
    last_commit = "—"
    changes = []

    if repo_ok:
        b = core.run_cmd(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=repo)
        if b["code"] == 0:
            branch = b["out"].strip()
        r = core.run_cmd(["git", "remote", "get-url", "origin"], cwd=repo)
        if r["code"] == 0:
            remote = r["out"].strip()
        lc = core.run_cmd(["git", "log", "-1", "--pretty=format:%h — %s (%cr)"], cwd=repo)
        if lc["code"] == 0:
            last_commit = lc["out"].strip()
        changes = core.parse_git_status(repo)

    home = Path.home()
    stow_status = []
    for mod, rel_targets in core.STOW_TARGETS:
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

    scheme = core.run_cmd(["kreadconfig6", "--file", "kdeglobals", "--group", "General", "--key", "ColorScheme"])
    kde_scheme = scheme["out"].strip() if scheme["code"] == 0 and scheme["out"].strip() else "Не определена"

    tools = {
        "helium_update": (home / ".local" / "bin" / "helium-update").exists(),
        "zapret_update": (home / ".local" / "bin" / "zapret-update").exists(),
        "hpwnr": core.run_cmd(["which", "hpwnr"])["code"] == 0,
        "arch_icon": (home / ".local" / "share" / "icons" / "arch-zero-246.svg").exists(),
    }

    z_state = core.run_cmd(["systemctl", "is-active", "zapret2"])["out"].strip()
    sr_state = core.run_cmd(["systemctl", "is-active", "systemd-resolved"])["out"].strip()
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

    return {
        "repo_path": str(repo),
        "repo_ok": repo_ok,
        "branch": branch,
        "remote": remote,
        "last_commit": last_commit,
        "changes_count": len(changes),
        "kde_scheme": kde_scheme,
        "kitty_zero_246": (home / ".config" / "kitty" / "theme.conf").exists(),
        "stow": stow_status,
        "tools": tools,
        "converters": get_converter_status(),
        "services": {"zapret2": z_state == "active", "dot": dot_mode},
    }

@router.post("/api/settings/repo")
def api_set_repo(req: RepoSettingRequest):
    p = Path(req.repo_path).expanduser()
    if not (p / ".git").is_dir():
        raise HTTPException(status_code=400, detail="В указанной папке нет .git репозитория")
    conn = core.get_db()
    try:
        conn.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", ("repo_path", str(p)))
        conn.commit()
    finally:
        conn.close()
    core.log_action("SETTINGS", f"Изменён путь репозитория: {p}")
    return {"ok": True, "repo_path": str(p)}

@router.post("/api/scripts/check-syntax")
def api_check_syntax():
    repo = core.get_repo_dir()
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
    res = core.run_cmd(["bash", "-n", *existing], cwd=repo)
    ok = res["code"] == 0
    core.log_action("SYNTAX_CHECK", f"Проверка {len(existing)} скриптов: {'OK' if ok else res['err']}", "ok" if ok else "error")
    return {"ok": ok, "scripts": existing, "output": res["err"] if not ok else "Все скрипты прошли проверку bash -n без ошибок!"}

@router.post("/api/theme/apply")
def api_apply_theme():
    repo = core.get_repo_dir()
    script = repo / "extras" / "zero-246" / "apply-zero-246.sh"
    if not script.is_file():
        raise HTTPException(status_code=404, detail=f"Скрипт не найден: {script}")

    res = core.run_cmd(["bash", str(script)], cwd=script.parent, timeout=45)
    if res["code"] != 0:
        err_msg = (res["err"] or res["out"] or "Ошибка запуска apply-zero-246.sh").strip()
        core.log_action("THEME_APPLY", err_msg, "error")
        raise HTTPException(status_code=500, detail=err_msg)

    icon_cache = Path.home() / ".cache" / "icon-cache.kcache"
    if icon_cache.exists():
        try:
            icon_cache.unlink()
        except OSError:
            pass

    restarted_shell = False
    if core.run_cmd(["systemctl", "--user", "is-active", "--quiet", "plasma-plasmashell.service"])["code"] == 0:
        restarted_shell = core.run_cmd(["systemctl", "--user", "restart", "plasma-plasmashell.service"], timeout=20)["code"] == 0

    msg = (res["out"] or "Zero 246 применён.").strip()
    if restarted_shell:
        msg += "\nПанель Plasma перезапущена (иконка Arch обновлена)."
    core.log_action("THEME_APPLY", "Применена тема Zero 246" + (" + перезапуск панели" if restarted_shell else ""), "ok")
    return {"ok": True, "restarted_shell": restarted_shell, "output": msg}
