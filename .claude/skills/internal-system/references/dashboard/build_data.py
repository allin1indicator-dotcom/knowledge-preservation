"""Read the state files of the projects listed in a hub config and write data.json.

Read-only on the projects. Usage:
  python3 build_data.py <hub.json> <clones_dir> <out data.json> [--prev <data.json precedente>] [--heads <heads.json>]
  python3 build_data.py <hub.json> --check <heads.json> [--prev <data.json precedente>]
--check asks the remote HEAD of each project (git ls-remote, no clone), writes <heads.json>
({repo: commit}) and prints "clona: <slug> ..." for the projects to clone, or "invariato".
--heads lets a project without a clone be reused from the remote commit.
With --prev, a project whose clone commit and config are unchanged is copied from the previous
data (not re-read); if no project changed, nothing is written and "invariato" is printed.
Each project is expected at <clones_dir>/<repo name, lowercase>.
Standard-only stdlib; no network. Diary entries and the files Claude Code reads at session
start come from measure.py, so the Hub and /apply-method recognise the same things.
"""
import hashlib
import json
import re
import subprocess
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "measure"))
from measure import diary_heads, measure, start_files  # noqa: E402

ID_RE = re.compile(r"^(?:[A-Z]{2,4}-\d+|D\d+)$")
STRIP = re.compile(r"\*+|`|⚠")


def clean(s, n=None):
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", s)
    s = STRIP.sub("", s).replace("&#39;", "'").strip()
    return s if n is None or len(s) <= n else s[: n - 1].rstrip() + "…"


def read(path):
    return path.read_text(encoding="utf-8") if path.exists() else ""


def tables(text):
    """Yield (category_heading, header_cells, rows) for tables whose first header is ID."""
    cat, lines, i = "", text.splitlines(), 0
    while i < len(lines):
        m = re.match(r"^#{2,4}\s+([A-Z]{2,4})\s*·", lines[i])
        if m:
            cat = m.group(1)
        if lines[i].startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|?$", lines[i + 1]):
            head = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows, j = [], i + 2
            while j < len(lines) and lines[j].startswith("|"):
                rows.append([c.strip() for c in lines[j].strip().strip("|").split("|")])
                j += 1
            if head and head[0].lower() == "id":
                yield cat, head, rows
            i = j
            continue
        i += 1


def items(text, status):
    out = []
    for cat, head, rows in tables(text):
        col = {h.lower(): k for k, h in enumerate(head)}
        for r in rows:
            iid = clean(r[0])
            if not ID_RE.match(iid):
                continue
            get = lambda name: clean(r[col[name]]) if name in col and col[name] < len(r) else ""
            out.append({
                "id": iid,
                "cat": iid.split("-")[0] if "-" in iid else "D",
                "cosa": clean(r[col["cosa"]], 160) if "cosa" in col and col["cosa"] < len(r) else "",
                "chi": get("chi"),
                "stato": clean(get("stato"), 90),
                "warn": (r[col["cosa"]] if "cosa" in col and col["cosa"] < len(r) else "").lstrip("* ").startswith("⚠"),
                "status": status,
            })
    return out


def checks(text):
    """Checklist points: `- [ ] CAT-01 text` / `- [x] ...`."""
    out = []
    for m in re.finditer(r"^\s*[-*] \[([ xX])\] (\S+?)[:·—-]?\s+(.*)$", text, re.M):
        if ID_RE.match(m.group(2)):
            out.append({"id": m.group(2), "text": clean(m.group(3), 160), "done": m.group(1) != " "})
    return out


def in_breve(text):
    m = re.search(r"^##\s+(?:Brief|In breve)[^\n]*\n(.*?)(?=^##\s)", text, re.S | re.M)
    if not m:
        return None
    kv, extra = {}, []
    for line in m.group(1).splitlines():
        line = line.strip()
        if not line.startswith("-"):
            continue
        k = re.match(r"^-\s+\*\*([^*:]+):?\*\*:?\s*(.*)$", line)
        if k:
            kv[k.group(1).strip().lower()] = clean(k.group(2), 260)
        else:
            extra.append(clean(line.lstrip("- "), 260))
    return {"kv": kv, "extra": extra}


def diary(text, n=3):
    """Last n entries: numbered (#N · date) or with a date in the title (measure.diary_heads).
    Text: the first bullet for numbered entries, the title for the others."""
    out = []
    for h in diary_heads(text)[:n]:
        first = next((l.strip("- ").strip() for l in h["body"].splitlines() if l.strip().startswith("-")), "")
        out.append({"n": h["n"], "date": h["date"], "text": clean(first if h["n"] else h["title"], 220)})
    return out



def head_commit(base):
    """HEAD of the clone (read-only, no network); None when it is not a git clone."""
    try:
        r = subprocess.run(["git", "-C", str(base), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=20)
        return r.stdout.strip() or None
    except (OSError, subprocess.SubprocessError):
        return None


def remote_head(repo):
    """HEAD commit of a GitHub repo without cloning; None if unreachable (then the project is cloned)."""
    try:
        r = subprocess.run(["git", "ls-remote", f"https://github.com/{repo}", "HEAD"], capture_output=True, text=True, timeout=60)
        return r.stdout.split()[0] if r.returncode == 0 and r.stdout.strip() else None
    except (OSError, subprocess.SubprocessError):
        return None


def check(hub, heads_out, prev=None):
    """Which projects need a clone: remote HEAD or config differ from the previous data."""
    cfg = json.loads(Path(hub).read_text(encoding="utf-8"))
    old = json.loads(Path(prev).read_text(encoding="utf-8")) if prev and Path(prev).is_file() else None
    oldp = {p["slug"]: p for p in (old or {}).get("projects", [])}
    heads, todo = {}, []
    for p in cfg["projects"]:
        heads[p["repo"]] = remote_head(p["repo"])
        o = oldp.get(p["slug"])
        if not (o and heads[p["repo"]] and o.get("commit") == heads[p["repo"]] and o.get("cfg_key") == cfg_key(p)):
            todo.append(p["slug"])
    Path(heads_out).write_text(json.dumps(heads, indent=1), encoding="utf-8")
    print("clona: " + " ".join(todo) if todo or not old else "invariato: nessun repo cambiato, niente clone")


def cfg_key(cfg):
    return hashlib.sha1(json.dumps(cfg, sort_keys=True).encode()).hexdigest()[:12]


def tokens(cfg, base):
    """Words read at session start (Brief only when present) and the measure.py limits. Tokens = words x 1.5: an estimate, not comparable with explain-usage (adopt.md, «Prova A/B», rule 5)."""
    m = measure(base, cfg.get("state", "ROADMAP.md"), cfg.get("standby", "docs/standby.md"), cfg.get("diary", "CHANGELOG.md"), None)["metrics"]
    return {"words": m["words_start_session"], "tokens_est": round(m["words_start_session"] * 1.5),
            "brief_lines": m["brief_lines"], "brief_ok": m["brief_ok"], "items_long": len(m["items_long_ids"]),
            "diary_entries": m.get("diary_entries", 0), "basket": m["words_start_basket"]}


def project(cfg, root):
    base = root / cfg["repo"].split("/")[-1].lower()
    state = read(base / cfg.get("state", "ROADMAP.md"))
    d = {"slug": cfg["slug"], "name": cfg["name"], "repo": cfg["repo"],
         "state_file": cfg.get("state", "ROADMAP.md"), "found": bool(state), "link": cfg.get("artifact", "")}
    brief = in_breve(state)
    d["in_breve"] = brief
    d["open"] = items(state, "open")
    standby = read(base / cfg.get("standby", "docs/standby.md"))
    d["standby"] = items(standby, "standby")
    d["checklist"] = checks(read(base / cfg["checklist"])) if cfg.get("checklist") else []
    d["diary"] = diary(read(base / cfg.get("diary", "CHANGELOG.md")))
    kv = (brief or {}).get("kv", {})
    d["obiettivo"] = kv.get("obiettivo ora", "")
    d["pr_aperta"] = kv.get("pr aperta", "")
    d["prossimo"] = kv.get("prossimo passo", "")
    claude = "".join(read(f) for f in start_files(base))  # AGENTS.md counts only if CLAUDE.md imports it
    d["standard"] = {
        "in_breve": brief is not None,
        "pr_aperta": "pr aperta" in kv,
        "prossimo_passo": "prossimo passo" in kv,
        "ids_per_categoria": any(i["cat"] != "D" for i in d["open"]),
        "dettagli": (base / "docs/details").is_dir() or (base / "docs/dettagli").is_dir(),
        "standby": bool(standby) and any(w in cfg.get("standby", "docs/standby.md") for w in ("standby", "parcheggiati")),
        "diario": bool(d["diary"]),
        "claude_md": bool(claude),
    }
    d["counts"] = {"aperte": len(d["open"]), "standby": len(d["standby"])}
    d["tokens"] = tokens(cfg, base) if state else None
    d["commit"], d["cfg_key"] = head_commit(base), cfg_key(cfg)
    if d["tokens"]:  # size of this project's block in the regenerated page (the script itself uses no tokens)
        w = len(json.dumps({k: v for k, v in d.items() if k != "tokens"}, ensure_ascii=False).split())
        d["tokens"].update(regen_words=w, regen_tokens_est=round(w * 1.5))
    return d



def reuse(cfg, root, prev, heads=None):
    """Previous block of this project if commit (clone HEAD, else remote HEAD from --heads) and config are the same, else None."""
    old = (prev or {}).get(cfg["slug"])
    base = root / cfg["repo"].split("/")[-1].lower()
    commit = head_commit(base) if base.is_dir() else (heads or {}).get(cfg["repo"])
    return old if old and commit and old.get("commit") == commit and old.get("cfg_key") == cfg_key(cfg) else None


def main(hub, clones, out, prev=None, heads=None):
    cfg = json.loads(Path(hub).read_text(encoding="utf-8"))
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "schema"))
    from validate import check
    check("hub", cfg)
    root = Path(clones)
    heads = json.loads(Path(heads).read_text(encoding="utf-8")) if heads and Path(heads).is_file() else None
    old = json.loads(Path(prev).read_text(encoding="utf-8")) if prev and Path(prev).is_file() else None
    oldp = {p["slug"]: p for p in (old or {}).get("projects", [])}
    reused, projects = 0, []
    for p in cfg["projects"]:
        r = reuse(p, root, oldp, heads)
        reused += bool(r)
        projects.append(r or project(p, root))
    if old and reused == len(projects) and [p["slug"] for p in projects] == [p["slug"] for p in old.get("projects", [])]:
        print(f"invariato: nessun repo cambiato ({reused} progetti), niente da rigenerare né ripubblicare")
        return
    data = {"generated_at": date.today().isoformat(), "owner": cfg["owner"], "projects": projects}
    Path(out).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    for p in data["projects"]:
        print(f'{p["slug"]}: {p["counts"]["aperte"]} aperte, {p["counts"]["standby"]} standby, '
              f'standard {sum(p["standard"].values())}/{len(p["standard"])}' + ("" if p["found"] else " (stato non trovato)"))


if __name__ == "__main__":
    args = sys.argv[1:]
    def opt(name):
        v = args.pop(args.index(name) + 1) if name in args else None
        if name in args:
            args.remove(name)
        return v
    prev, heads, chk = opt("--prev"), opt("--heads"), opt("--check")
    if chk:
        check(args[0], chk, prev)
    else:
        main(*args[:3], prev=prev, heads=heads)
