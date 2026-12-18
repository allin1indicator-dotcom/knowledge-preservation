#!/usr/bin/env python3
"""Mechanical checks of /close-session and the schede files. Zero AI.

Usage: python3 close_check.py <repo_root> <out_dir>
Checks: ROADMAP IDs unique, project map complete (mappa_check.py), «Aggiornato» date = newest CHANGELOG date, schede ids unique;
then runs build_schede.py, so <out_dir>/{repo,skill,regole}.json are ready for one `db_write_files`.
Exit 1 on any error (the PR check uses it as a gate).
"""
import collections
import importlib.util
import json
import os
import re
import sys

root, out = sys.argv[1], sys.argv[2]
errors = []

roadmap = open(os.path.join(root, "ROADMAP.md"), encoding="utf-8").read()
ids = re.findall(r"^\| ((?:[a-z]+(?:-[a-z]+)*-\d+)|EFF-\d+) \|", roadmap, re.M)
for i, n in collections.Counter(ids).items():
    if n > 1:
        errors.append(f"ROADMAP: ID {i} compare {n} volte (gli ID non si riusano)")

updated = re.search(r"\*\*Aggiornato:\*\* (\d{4}-\d{2}-\d{2})", roadmap)
newest = re.search(r"^## (\d{4}-\d{2}-\d{2})", open(os.path.join(root, "CHANGELOG.md"), encoding="utf-8").read(), re.M)
if updated and newest and updated.group(1) != newest.group(1):
    errors.append(f"ROADMAP «Aggiornato» {updated.group(1)} ≠ prima voce di CHANGELOG {newest.group(1)}")

src = json.load(open(os.path.join(root, "docs/schede.json"), encoding="utf-8"))
for name in ("repo", "skill", "regole"):
    for i, n in collections.Counter(r["id"] for r in src[name]).items():
        if n > 1:
            errors.append(f"schede.json «{name}»: id {i} doppio")

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mappa_check  # noqa: E402

errors += mappa_check.check(root)

spec = importlib.util.spec_from_file_location("build_schede", os.path.join(os.path.dirname(os.path.abspath(__file__)), "build_schede.py"))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
mod.main(root, out)

for e in errors:
    print("ERRORE:", e)
print("close_check:", "ok" if not errors else f"{len(errors)} errori")
sys.exit(1 if errors else 0)
