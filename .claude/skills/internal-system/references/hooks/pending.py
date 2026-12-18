#!/usr/bin/env python3
"""Pending work of the repo: open PRs, branches without PR, ROADMAP «PR aperta» line. Zero AI.

Usage: python3 pending.py [repo_root]   (needs `gh`; REST only, GraphQL is blocked)
Prints the table of `references/open.md` with the proposal for each row. Never fails the caller.
"""
import datetime
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("CLAUDE_PROJECT_DIR", ".")
STALE_DAYS = 3


def sh(*cmd):
    return subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=30).stdout.strip()


def api(path):
    out = sh("gh", "api", path)
    return json.loads(out) if out else None


def age_days(iso):
    t = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return (datetime.datetime.now(datetime.timezone.utc) - t).days


def proposal(draft, state, ahead, behind, days):
    if days > STALE_DAYS or state == "dirty":
        return "Chiudi e annota"
    if behind and ahead:
        return "Aggiorna da main"
    return "Da valutare (bozza)" if draft else "Merge"


def main():
    repo = re.sub(r"\.git$", "", re.sub(r"^.*github\.com[:/]", "", sh("git", "remote", "get-url", "origin")))
    if not repo or api(f"repos/{repo}") is None:
        print("[pendenze] GitHub non raggiungibile.")
        return
    prs = api(f"repos/{repo}/pulls?state=open&per_page=20") or []

    def detail(pr):
        d = api(f"repos/{repo}/pulls/{pr['number']}")
        c = api(f"repos/{repo}/compare/main...{pr['head']['ref']}") or {}
        return pr, d, c.get("ahead_by", 0), c.get("behind_by", 0)

    with ThreadPoolExecutor(8) as ex:
        details = list(ex.map(detail, prs))
    rows = []
    for pr, d, ahead, behind in details:
        days = age_days(pr["updated_at"])
        state = d.get("mergeable_state", "?")
        rows.append((f"PR #{pr['number']} {pr['title']}", pr["head"]["ref"], f"{days} g", state + (" · bozza" if pr["draft"] else ""),
                     proposal(pr["draft"], state, ahead, behind, days)))
    heads = {pr["head"]["ref"] for pr in prs}
    # squash-merged branches always look «ahead»: a branch that ever had a PR is not pending
    had_pr = {p["head"]["ref"] for page in (1, 2, 3) for p in api(f"repos/{repo}/pulls?state=closed&per_page=100&page={page}") or []}
    all_branches = [b["name"] for b in api(f"repos/{repo}/branches?per_page=100") or [] if b["name"] != "main" and b["name"] not in heads]
    branches = [b for b in all_branches if b not in had_pr]
    ignored = len(all_branches) - len(branches)

    def ahead_of(b):
        return b, (api(f"repos/{repo}/compare/main...{b}") or {}).get("ahead_by", 0)

    with ThreadPoolExecutor(8) as ex:
        for b, ahead in ex.map(ahead_of, branches):
            if ahead:
                rows.append((f"Branch senza PR (+{ahead} commit)", b, "-", "-", "Apri PR (bozza)"))

    notes = []
    roadmap = os.path.join(ROOT, "ROADMAP.md")
    if os.path.exists(roadmap):
        line = next((l for l in open(roadmap, encoding="utf-8") if l.startswith("- **PR aperta:**")), "")
        cited = {int(n) for n in re.findall(r"#(\d+)", line.split("Ultime in")[0])}
        open_nums = {pr["number"] for pr in prs}
        for n in sorted(cited - open_nums):
            notes.append(f"ROADMAP «PR aperta» cita #{n}, che non è aperta: applica il passo 3 di session-close.md")
        for n in sorted(open_nums - cited):
            notes.append(f"PR #{n} è aperta ma non è nella riga «PR aperta» di ROADMAP")

    if ignored:
        notes.append(f"{ignored} branch già passati da una PR chiusa o unita ignorati (non si cancellano: il proxy lo blocca)")
    if not rows and not notes:
        print("[pendenze] Nessuna PR aperta né branch pendente.")
        return
    print("[pendenze] | Cosa | Branch | Età | Stato | Proposta |")
    for r in rows:
        print("| " + " | ".join(r) + " |")
    for n in notes:
        print("- " + n)
    print("Esegui solo con l'ok della persona (merge: frase «unisci la PR #N»).")


try:
    main()
except Exception as e:  # never block a session or a workflow
    print(f"[pendenze] controllo non riuscito ({type(e).__name__}): lancia /pending.")
