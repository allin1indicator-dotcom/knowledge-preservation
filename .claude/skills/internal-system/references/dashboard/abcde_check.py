#!/usr/bin/env python3
"""Mechanical check of a one-shot ABCDE run (rules/one-shot.md, step 6). Zero AI.

Usage: python3 abcde_check.py <trace.json> [--root .] [--base origin/main]
trace: {"unita":[{"id","a":{"v","f","fo","ef","p","min"},"dir":"rich|auto","c":[{"nome","p"}],"d":{"p"},
                  "giri","applicata","perche","revisore","stato"?}]}
Prints one «scostamento: …» line per deviation from rules/confronta.md, or «nessuno».
"""
import json
import subprocess
import sys

REGISTRATION = ("docs/schede.json", "docs/mappa.json", "CHANGELOG.md", "ROADMAP.md")
SENSITIVE = (".claude/skills/internal-system/references/rules/", ".claude/skills/internal-system/references/dashboard/",
             "docs/decisions/", "ChatGPT/")
MAX_LINES = 35  # «circa 30 righe»


def git(root, *args):
    try:
        return subprocess.run(["git", "-C", root, *args], capture_output=True, text=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return None


def diff_stats(root, base):
    out = git(root, "diff", "--numstat", base)
    if out is None:
        return None
    files = {}
    for line in out.splitlines():
        a, d, f = line.split("\t", 2)
        files[f] = (int(a) if a.isdigit() else 0) + (int(d) if d.isdigit() else 0)
    return files


def check(trace, root=".", base="origin/main"):
    issues = []
    stats = diff_stats(root, base)
    changed = {f: n for f, n in (stats or {}).items() if f not in REGISTRATION}
    applied = [u for u in trace.get("unita", []) if u.get("applicata")]
    if stats is not None and applied:
        lines = sum(changed.values())
        if len(changed) > 2 or lines > MAX_LINES:
            issues.append("soglia superata dalla PR: %d file, %d righe (limite 2 file, ~30 righe)" % (len(changed), lines))
    touches_sensitive = any(f.startswith(SENSITIVE) for f in changed)
    for u in trace.get("unita", []):
        a, cs, d = u.get("a", {}), u.get("c", []), u.get("d", {})
        i = u.get("id", "?")
        if len(cs) > 4:
            issues.append("%s: %d C (massimo 4)" % (i, len(cs)))
        for c in cs:
            if a.get("p") is not None and c.get("p") is not None and c["p"] < a["p"] + 5:
                issues.append("%s: C «%s» %s non supera A (%s) di 5 punti" % (i, c.get("nome", "?"), c["p"], a["p"]))
        if u.get("applicata") and cs and d.get("p") is not None and d["p"] < max(c.get("p", 0) for c in cs):
            issues.append("%s: D (%s) sotto la migliore C" % (i, d["p"]))
        if u.get("applicata") and d.get("p") is not None and a.get("p") is not None and d["p"] - a["p"] < 5 \
                and "errore" not in str(u.get("perche", "")).lower():
            issues.append("%s: plateau applicato (D guadagna %d punti)" % (i, d["p"] - a["p"]))
        if u.get("giri", 1) > 2:
            issues.append("%s: %s giri (massimo 2)" % (i, u["giri"]))
        if u.get("stato") == "E":
            issues.append("%s: assegnata E in un ciclo (al massimo candidata E)" % i)
        if u.get("applicata") and touches_sensitive and not u.get("revisore"):
            issues.append("%s: modifica di regole, script, decisioni o dati senza revisore a freddo né «revisione non necessaria: motivo»" % i)
    branch = (git(root, "rev-parse", "--abbrev-ref", "HEAD") or "").strip()
    if branch == "main":
        issues.append("lavoro eseguito su main (serve un branch)")
    return issues


if __name__ == "__main__":
    args = sys.argv[1:]
    root = args[args.index("--root") + 1] if "--root" in args else "."
    base = args[args.index("--base") + 1] if "--base" in args else "origin/main"
    trace = json.load(open(args[0], encoding="utf-8"))
    found = check(trace, root, base)
    print("\n".join("scostamento: " + x for x in found) if found else "nessuno")
