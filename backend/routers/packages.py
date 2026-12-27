import re
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend import core

router = APIRouter(prefix="/api/packages", tags=["packages"])

TARGETS = {
    "common": "common/packages-common.txt",
    "extra": "common/packages-extra.txt",
    "flatpak": "common/packages-flatpak.txt",
}

class PackageRequest(BaseModel):
    package: str
    target: str

def read_pkg_file(path: Path) -> set:
    if not path.is_file():
        return set()
    return {
        ln.strip()
        for ln in path.read_text(encoding="utf-8", errors="replace").splitlines()
        if ln.strip() and not ln.strip().startswith("#")
    }

@router.get("")
def api_packages():
    repo = core.get_repo_dir()
    common_set = read_pkg_file(repo / "common" / "packages-common.txt")
    extra_set = read_pkg_file(repo / "common" / "packages-extra.txt")
    desktop_set = read_pkg_file(repo / "desktop" / "packages-desktop.txt")
    laptop_set = read_pkg_file(repo / "laptop" / "packages-laptop.txt")
    flatpak_repo_set = read_pkg_file(repo / "common" / "packages-flatpak.txt")

    all_repo_native = common_set | extra_set | desktop_set | laptop_set

    exp_res = core.run_cmd(["pacman", "-Qqe"])
    for_res = core.run_cmd(["pacman", "-Qqm"])
    all_res = core.run_cmd(["pacman", "-Qq"])

    explicit_all = set(exp_res["out"].split()) if exp_res["code"] == 0 else set()
    foreign_all = set(for_res["out"].split()) if for_res["code"] == 0 else set()
    installed_all = set(all_res["out"].split()) if all_res["code"] == 0 else set()

    explicit_native = explicit_all - foreign_all
    missing_from_repo = sorted(explicit_native - all_repo_native)
    not_installed_from_repo = sorted((common_set | extra_set) - installed_all)

    fp_res = core.run_cmd(["flatpak", "list", "--app", "--columns=application"])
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

@router.post("/add")
def api_packages_add(req: PackageRequest):
    pkg = req.package.strip()
    if not pkg or not re.match(r"^[A-Za-z0-9@._+-]+$", pkg):
        raise HTTPException(status_code=400, detail="Некорректное имя пакета")
    if req.target not in TARGETS:
        raise HTTPException(status_code=400, detail="Неизвестный целевой файл")

    file_path = core.resolve_repo_file(TARGETS[req.target])
    existing = read_pkg_file(file_path)
    existing.add(pkg)
    file_path.parent.mkdir(parents=True, exist_ok=True)
    file_path.write_text("\n".join(sorted(existing)) + "\n", encoding="utf-8")
    core.log_action("PKG_ADD", f"Пакет '{pkg}' добавлен в {TARGETS[req.target]}")
    return {"ok": True, "file": TARGETS[req.target]}

@router.post("/remove")
def api_packages_remove(req: PackageRequest):
    pkg = req.package.strip()
    if req.target not in TARGETS:
        raise HTTPException(status_code=400, detail="Неизвестный целевой файл")

    file_path = core.resolve_repo_file(TARGETS[req.target])
    existing = read_pkg_file(file_path)
    if pkg not in existing:
        raise HTTPException(status_code=404, detail="Пакет не найден в файле")
    existing.discard(pkg)
    file_path.write_text(("\n".join(sorted(existing)) + "\n") if existing else "", encoding="utf-8")
    core.log_action("PKG_DEL", f"Пакет '{pkg}' удалён из {TARGETS[req.target]}")
    return {"ok": True, "file": TARGETS[req.target]}
