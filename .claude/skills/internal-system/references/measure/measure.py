"""Measure facts about a project repo, read-only. No judgement, no network.

Usage:
  python3 measure.py <repo_dir> [--state ROADMAP.md] [--standby docs/standby.md]
                     [--diary CHANGELOG.md] [--memory MEMORY.md] [--state-kb-cap KB] [--prs prs.json] [--out metrics.json]
prs.json (optional): [{"number": 1, "title": "...", "body": "..."}] from `gh api`.
Output: JSON {"words_start", "metrics": {...}}; fits `adozione.schema.json`.
Words at session start follow Claude Code: CLAUDE.md (or .claude/CLAUDE.md, CLAUDE.local.md)
plus the files they import with @path; AGENTS.md only when imported. The memory index
(--memory, first 200 lines) is reported apart, not added to words_start.
Items: rows of tables whose first header is ID, and top-level bullet or numbered list items
(outside the Brief and code blocks). Diary entries: H2 headings with a number (#N) or a date
(2026-12-05, 5/12/2026, or 5/12 with the year taken from the file).
Tokens are an estimate (words x 1.5, Italian text), not a measurement:
real tokens come from the `explain-usage` skill (adopt.md, «Prova A/B»).
"""
import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

ITEM_MAX = 80  # words per ROADMAP/standby item (features.md, Docs)
BRIEF_MAX_LINES = 25
MEMORY_LINES = 200  # lines of MEMORY.md that Claude Code loads
IMPORT_DEPTH = 5  # @import hops followed by Claude Code
RULES_FILES = ("CLAUDE.md", ".claude/CLAUDE.md", "CLAUDE.local.md")
PR_FIELDS = ("Chi", "Cosa", "Perché", "ID", "Verificato", "Azioni")
ID_RE = re.compile(r"^(?:[A-Z]{2,4}-\d+|D\d+)$")
STRIP = re.compile(r"\*+|`|⚠")
FENCE = re.compile(r"^\s*(```|~~~)")
IMPORT_RE = re.compile(r"(?:^|\s)@([^\s`]+)")
ITEM_START = re.compile(r"^(?:[-*+]|\d{1,3}[.)])\s+(.*)$")
LEAD_ID = re.compile(r"^[*`\s]*([A-Z]{2,4}-\d+|D\d+)\b")
DIARY_NUM = re.compile(r"^#(\d+)\b|^(\d+)\s*·")
ISO_DATE = re.compile(r"(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)")
DM_DATE = re.compile(r"(?<![\d/])(\d{1,2})/(\d{1,2})(?:/(\d{4}|\d{2}))?(?![\d/])")


def read(p):
    return p.read_text(encoding="utf-8") if p.exists() else ""


def words(t):
    return len(t.split())


def unfenced(text):
    """Lines of text with the content of ``` / ~~~ blocks blanked (line numbers kept)."""
    out, inside = [], False
    for line in text.splitlines():
        if FENCE.match(line):
            inside = not inside
            out.append("")
        else:
            out.append("" if inside else line)
    return out


def start_files(base):
    """Files Claude Code reads at session start: CLAUDE.md and what it imports with @path."""
    seen, order = set(), []

    def visit(path, depth):
        key = path.resolve()
        if key in seen or not path.is_file():
            return
        seen.add(key)
        order.append(path)
        if depth >= IMPORT_DEPTH:
            return
        for line in unfenced(read(path)):
            for ref in IMPORT_RE.findall(re.sub(r"`[^`]*`", "", line)):
                ref = ref.rstrip(".,;:)!?")
                if ref and not ref.startswith(("~", "/", "\\")) and ":" not in ref:
                    visit(path.parent / ref, depth + 1)

    for n in RULES_FILES:
        visit(base / n, 0)
    return order


def rel(base, path):
    try:
        return path.resolve().relative_to(base.resolve()).as_posix()
    except ValueError:
        return str(path)


def first(base, names):
    for n in names:
        if (base / n).exists():
            return n
    return names[0]


def brief_block(state):
    """Text between the Brief heading and the next H2 (also «In breve»)."""
    m = re.search(r"^##\s+(?:Brief|In breve)\b.*?\n(.*?)(?=^##\s|\Z)", state, re.S | re.M)
    return m.group(1) if m else None


def table_items(text):
    """Yield (id, words of the «Cosa» cell, or of the row if no such column) for tables whose first header is ID."""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        if lines[i].startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|-]+\|?$", lines[i + 1]):
            head = [c.strip().lower() for c in lines[i].strip().strip("|").split("|")]
            j = i + 2
            while j < len(lines) and lines[j].startswith("|"):
                if head and head[0] == "id":
                    cells = [c.strip() for c in lines[j].strip().strip("|").split("|")]
                    iid = STRIP.sub("", cells[0]).strip()
                    if ID_RE.match(iid):
                        k = head.index("cosa") if "cosa" in head else -1
                        yield iid, words(cells[k] if 0 < k < len(cells) else " ".join(cells[1:]))
                j += 1
            i = j
            continue
        i += 1


def list_items(text, name):
    """Yield (id or «file:line», words) for top-level list items (bullet or numbered), outside the
    Brief block and code blocks. An item goes on through indented lines (sub-items included)
    and lazy continuation lines; a blank line followed by text at column 0 ends it."""
    cur, brief, blank = None, False, False
    for n, line in enumerate(unfenced(text), 1):
        if re.match(r"^#{1,6}\s", line):
            if cur:
                yield tuple(cur)
            cur, blank = None, False
            brief = bool(re.match(r"^##\s+(?:Brief|In breve)\b", line))
            continue
        m = ITEM_START.match(line)
        if m:
            if cur:
                yield tuple(cur)
            lead = LEAD_ID.match(m.group(1))
            cur = None if brief else [lead.group(1) if lead else "%s:%d" % (name, n), words(m.group(1))]
        elif not line.strip():
            blank = True
            continue
        elif cur and (line[0] in " \t" or not (blank or line.startswith(("|", ">")))):
            cur[1] += words(line)
        elif cur:
            yield tuple(cur)
            cur = None
        blank = False
    if cur:
        yield tuple(cur)


def _valid(ymd):
    """A real calendar date; year 0 = unknown (checked on a leap year, so 29/2 passes)."""
    try:
        date(ymd[0] or 2000, ymd[1], ymd[2])
        return True
    except ValueError:
        return False


def _dates(title, year_hint, prev):
    """Dates in a heading as (y, m, d), and whether it has any date at all. A day/month without
    year gets the year (hint ±1) closest to the previous entry; with no year in the file, none."""
    found = [tuple(int(x) for x in g) for g in ISO_DATE.findall(title)]
    dated = any(_valid(x) for x in found)
    for d, mo, y in DM_DATE.findall(title):
        d, mo = int(d), int(mo)
        if not _valid((0, mo, d)):
            continue
        dated = True
        if y:
            found.append((int(y) + (2000 if len(y) == 2 else 0), mo, d))
        elif year_hint:
            ys = [year_hint - 1, year_hint, year_hint + 1]
            ref = prev or (year_hint, mo, d)
            found.append(min(((yy, mo, d) for yy in ys), key=lambda x: abs(_ordinal(x) - _ordinal(ref))))
    return [x for x in found if _valid(x)], dated


def _ordinal(ymd):
    y, m, d = ymd
    return y * 372 + (m - 1) * 31 + d


def diary_heads(text):
    """Diary entries: H2 headings with a number (#N, «N ·») or a date. Shared with build_data.py.
    Each: {"n": "22" or "", "date": "2026-12-05" or "", "title": heading text, "body": text below}."""
    lines = unfenced(text)
    hint = next((int(y) for y, _, _ in ISO_DATE.findall(text)), None)
    if hint is None:
        hint = next((int(y) + (2000 if len(y) == 2 else 0) for _, _, y in DM_DATE.findall(text) if y), None)
    out, prev = [], None
    for i, line in enumerate(lines):
        h = re.match(r"^##\s+(.+?)\s*#*\s*$", line)
        if not h:
            continue
        title = h.group(1)
        num = DIARY_NUM.match(title)
        dates, dated = _dates(title, hint, prev)
        if not num and not dated:
            continue
        j = i + 1
        while j < len(lines) and not re.match(r"^#{1,2}\s", lines[j]):
            j += 1
        last = max(dates) if dates else None
        if last:
            prev, hint = last, last[0]
        out.append({"n": (num.group(1) or num.group(2)) if num else "",
                    "date": "%04d-%02d-%02d" % last if last else "",
                    "title": title, "body": "\n".join(lines[i + 1:j])})
    return out


def diary_info(text):
    heads = diary_heads(text)
    nums = [int(h["n"]) for h in heads if h["n"]]
    dates = [h["date"] for h in heads if h["date"]]
    if nums:
        newest_first = nums == sorted(nums, reverse=True)
    else:
        newest_first = dates == sorted(dates, reverse=True) if dates else bool(heads)
    return {
        "diary_entries": len(heads),
        "diary_numbered": len(nums),
        "diary_last_date": max(dates) if dates else "",
        "diary_newest_first": newest_first,
        "diary_newest_on_top": bool(heads) and ((nums and int(heads[0]["n"] or -1) == max(nums)) or (not nums and dates and heads[0]["date"] == max(dates))),
        "diary_words": words(text),
    }


def pr_info(prs):
    ok = [p for p in prs if all(re.search(r"\*\*" + f, p.get("body") or "") for f in PR_FIELDS[:5])]
    return {"prs_checked": len(prs), "prs_conformant": len(ok)}


def measure(base, state_name, standby_name, diary_name, prs, memory=None, state_kb_cap=None):
    files = start_files(base)
    state = read(base / state_name)
    standby = read(base / standby_name)
    brief = brief_block(state)
    w_rules = sum(words(read(f)) for f in files)
    agents = base / "AGENTS.md"
    agents_unread = words(read(agents)) if agents.is_file() and agents.resolve() not in {f.resolve() for f in files} else 0
    w_state = words(state)
    start = w_rules + w_state
    items = []
    for text, name in ((state, state_name), (standby, standby_name)):
        items += list(table_items(text)) + list(list_items(text, Path(name).name))
    ids = [i for i, _ in items if ID_RE.match(i)]
    long_items = [i for i, w in items if w > ITEM_MAX]
    m = {
        "rules_files": [rel(base, f) for f in files],
        "words_rules": w_rules,
        "words_agents_md_unread": agents_unread,
        "words_state": w_state,
        "words_brief": words(brief) if brief else 0,
        "brief_lines": len([l for l in brief.splitlines() if l.strip()]) if brief else 0,
        "brief_ok": bool(brief) and len([l for l in brief.splitlines() if l.strip()]) <= BRIEF_MAX_LINES,
        "has_pr_aperta": bool(brief and re.search(r"PR aperta", brief)),
        "has_prossimo_passo": bool(brief and re.search(r"Prossimo passo", brief)),
        "words_start_brief_only": w_rules + (words(brief) if brief else w_state),
        "tokens_start_est": round(start * 1.5),
        "standby_words": words(standby),
        "standby_separate": words(standby) > 0,
        "items": len(items),
        "items_over_%d_words" % ITEM_MAX: len(long_items),
        "items_long_ids": long_items[:10],
        "ids_duplicated": sorted({i for i in ids if ids.count(i) > 1}),
        "has_details_dir": (base / "docs/details").is_dir() or (base / "docs/dettagli").is_dir(),
        "has_pr_template": (base / ".github/pull_request_template.md").exists(),
        "has_chats_file": (base / "docs/chats.md").exists() or "\n## Chat" in ("\n" + state),
        "has_adr": (base / "docs/decisions").is_dir(),
        "has_commands": (base / ".claude/skills").is_dir(),
    }
    m.update(diary_info(read(base / diary_name)))
    mem_words = 0
    if memory is not None:
        mem_words = words("\n".join(read(memory).splitlines()[:MEMORY_LINES]))
    m["words_start_session"] = w_rules + (words(brief) if brief else w_state) + mem_words
    m["words_start_basket"] = [rel(base, f) for f in files] + [state_name + (" (solo riassunto)" if brief else " (intero: manca il riassunto)")] + (["indice memoria"] if memory is not None else [])
    notes = []
    if not brief:
        notes.append("manca il riassunto: si conta tutto il file di stato")
    if agents_unread:
        notes.append("AGENTS.md non è importato da CLAUDE.md: Claude non lo legge e non è contato (%d parole)" % agents_unread)
    if memory is None:
        notes.append("indice della memoria non fornito: non contato")
    if m["diary_entries"] and not m["diary_newest_first"]:
        notes.append("il diario non è in ordine perfetto (di solito le voci vecchie in fondo sono in ordine inverso)" if m["diary_newest_on_top"] else "la voce più nuova non è in cima al diario")
    if not m["diary_numbered"] and m["diary_entries"]:
        notes.append("le voci del diario non hanno numero: contate dalla data nel titolo")
    notes.append("i token sono parole × 1,5, una stima")
    m["nota_script"] = "; ".join(notes) + "."
    if memory is not None:
        mem = read(memory).splitlines()[:MEMORY_LINES]
        m["memory_lines"] = len([l for l in mem if l.strip()])
        m["words_memory"] = words("\n".join(mem))
    if state_kb_cap is not None:
        kb = round((base / state_name).stat().st_size / 1024, 1) if (base / state_name).is_file() else 0
        m.update({"state_kb": kb, "state_kb_cap": state_kb_cap, "state_over_cap": kb > state_kb_cap})
    if prs is not None:
        m.update(pr_info(prs))
    return {"words_start": start, "metrics": m}


def main():
    a = argparse.ArgumentParser()
    a.add_argument("repo")
    a.add_argument("--state")
    a.add_argument("--standby")
    a.add_argument("--diary")
    a.add_argument("--memory")
    a.add_argument("--state-kb-cap", type=float)
    a.add_argument("--prs")
    a.add_argument("--out")
    a = a.parse_args()
    base = Path(a.repo)
    if not base.is_dir():
        sys.exit("measure: not a directory: %s" % base)
    prs = json.loads(read(Path(a.prs))) if a.prs else None
    out = measure(
        base,
        a.state or first(base, ["ROADMAP.md", "STATO.md"]),
        a.standby or first(base, ["docs/standby.md", "docs/parcheggiati.md"]),
        a.diary or first(base, ["CHANGELOG.md", "DIARIO.md"]),
        prs,
        Path(a.memory) if a.memory else None,
        a.state_kb_cap,
    )
    txt = json.dumps(out, ensure_ascii=False, indent=2)
    if a.out:
        Path(a.out).write_text(txt + "\n", encoding="utf-8")
    print(txt)


if __name__ == "__main__":
    main()
