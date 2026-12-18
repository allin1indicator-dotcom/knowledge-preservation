"""Project map for the «Mappa» scheda of «Le mie cose». Zero AI.

Source: docs/mappa.json (areas and units that are not rows of docs/schede.json).
check(root) -> errors: unique ids, existing `fonte`, valid `schede`, and every tracked file
covered by an area `copre` prefix (so the map includes the whole project).
build(root, scheda_counts) -> {"righe": [...], "aree": [...]} written by build_schede.py.
"""
import json
import os
import subprocess

SCHEDE = ("repo", "skill", "regole")


def load(root):
    return json.load(open(os.path.join(root, "docs/mappa.json"), encoding="utf-8"))


def tracked(root):
    try:
        out = subprocess.run(["git", "-C", root, "ls-files"], capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    return [f for f in out.splitlines() if f]


def check(root):
    errors, m, seen = [], load(root), set()
    for a in m["aree"]:
        for s in a.get("schede", []):
            if s not in SCHEDE:
                errors.append(f"mappa: area {a['id']}: scheda «{s}» sconosciuta")
        for u in a["unita"]:
            if u["id"] in seen:
                errors.append(f"mappa: id {u['id']} doppio")
            seen.add(u["id"])
            if u.get("fonte") and not os.path.exists(os.path.join(root, u["fonte"])):
                errors.append(f"mappa: {u['id']}: fonte {u['fonte']} non esiste")
    files = tracked(root)
    if files is not None:
        prefixes = [p for a in m["aree"] for p in a.get("copre", [])]
        for f in files:
            if not any(f == p or (p.endswith("/") and f.startswith(p)) for p in prefixes):
                errors.append(f"mappa: {f} non è coperto da nessuna area (aggiungi un prefisso a `copre`)")
    return errors


def build(root, counts):
    m = load(root)
    rows, aree = [], []
    for a in m["aree"]:
        for u in a["unita"]:
            r = {"area": a["id"], "nome": u["nome"], "tipo": u["tipo"]}
            r.update({k: v for k, v in u.items() if k != "nome"})
            rows.append(r)
        aree.append({"id": a["id"], "nome": a["nome"], "schede": {s: counts.get(s, 0) for s in a.get("schede", [])}})
    return {"righe": rows, "aree": aree}
