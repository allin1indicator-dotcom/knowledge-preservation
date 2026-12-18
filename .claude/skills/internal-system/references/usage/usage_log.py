#!/usr/bin/env python3
"""Stop hook: append the token usage of the session transcript to docs/usage/AAAA-MM.jsonl. Zero AI, never blocks (always exit 0).

Usage (hook): reads the hook JSON on stdin (transcript_path). Manual: usage_log.py --transcript FILE [--out DIR]
One row per assistant API message (duplicated transcript records of one message count once) and one per real user prompt.
Only numbers, ids and skill names are stored, never prompt text. Subagent rows (isSidechain, or files in <session>/subagents/) get sc=1.
Rows: a = {s,id,t,m,sc,in,c5,c1,cr,out,th,end,push,skill} · u = {s,id,t,sc:0,ids,skill,fix}
Re-running is safe: rows already in the files (same k,s,id) are skipped.
"""
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "taxonomy.json"), encoding="utf-8"))
TASK_ID = re.compile(r"\b((?:%s)-\d+)\b" % "|".join(re.escape(a) for a in CFG["areas"]), re.I)
FIX = [re.compile(p, re.I) for p in CFG["fix_markers"]]
PUSH = re.compile(r"\bgit\s+push\b")
REMINDER = re.compile(r"<system-reminder>.*?</system-reminder>", re.S)
COMMAND = re.compile(r"<command-name>/?([^<\s]+)</command-name>")


def prompt_text(d):
    """Text of a real user prompt, else None (tool results, meta and compaction summaries are not prompts)."""
    if d.get("isMeta") or d.get("isCompactSummary"):
        return None
    c = (d.get("message") or {}).get("content")
    if isinstance(c, list):
        if any(b.get("type") == "tool_result" for b in c if isinstance(b, dict)):
            return None
        c = "\n".join(b.get("text", "") for b in c if isinstance(b, dict) and b.get("type") == "text")
    if not isinstance(c, str):
        return None
    c = REMINDER.sub("", c).strip()
    return c or None


def user_row(d, session):
    text = prompt_text(d)
    if text is None:
        return None
    m = COMMAND.search(text) or re.match(r"/([\w:-]+)", text)
    ids = sorted({i.upper() if i.lower().startswith("eff") else i.lower() for i in TASK_ID.findall(text)})
    return {"k": "u", "s": session, "id": d.get("uuid"), "t": d.get("timestamp"), "sc": 0, "ids": ids,
            "skill": m.group(1) if m else None, "fix": int(len(text) <= 600 and any(p.search(text) for p in FIX))}  # corrections are short; long prompts are new requests


def parse(path, session, sub=False):
    msgs, users = {}, []
    for line in open(path, encoding="utf-8", errors="replace"):
        try:
            d = json.loads(line)
        except ValueError:
            continue
        sc = 1 if (sub or d.get("isSidechain")) else 0
        if d.get("type") == "user" and not sc:
            r = user_row(d, session)
            if r:
                users.append(r)
        elif d.get("type") == "assistant":
            m = d.get("message") or {}
            u = m.get("usage") or {}
            cc = u.get("cache_creation") or {}
            c1, c5 = cc.get("ephemeral_1h_input_tokens", 0), cc.get("ephemeral_5m_input_tokens", 0)
            if not cc:
                c5 = u.get("cache_creation_input_tokens", 0)
            blocks = [b for b in (m.get("content") or []) if isinstance(b, dict) and b.get("type") == "tool_use"]
            push = any(b.get("name") == "Bash" and PUSH.search((b.get("input") or {}).get("command", "")) for b in blocks)
            skill = next(((b.get("input") or {}).get("skill") for b in blocks if b.get("name") == "Skill"), None)
            mid = m.get("id") or d.get("uuid")
            r = {"k": "a", "s": session, "id": mid, "t": d.get("timestamp"), "m": m.get("model"), "sc": sc,
                 "in": u.get("input_tokens", 0), "c5": c5, "c1": c1, "cr": u.get("cache_read_input_tokens", 0),
                 "out": u.get("output_tokens", 0), "th": (u.get("output_tokens_details") or {}).get("thinking_tokens", 0),
                 "end": int(m.get("stop_reason") == "end_turn"), "push": int(push), "skill": skill}
            prev = msgs.get(mid)
            if prev:  # blocks of one message are separate records: keep earliest time, merge flags
                r["t"] = prev["t"] or r["t"]
                r["push"] = prev["push"] or r["push"]
                r["skill"] = prev["skill"] or r["skill"]
                r["end"] = prev["end"] or r["end"]
            msgs[mid] = r
    return users + [r for r in msgs.values() if any(r[k] for k in ("in", "c5", "c1", "cr", "out"))]


def collect(transcript):
    session = os.path.splitext(os.path.basename(transcript))[0]
    rows = parse(transcript, session)
    for f in sorted(glob.glob(os.path.join(os.path.splitext(transcript)[0], "subagents", "*.jsonl"))):
        rows += parse(f, session, sub=True)
    return rows


def append(rows, out):
    os.makedirs(out, exist_ok=True)
    seen = set()
    for f in glob.glob(os.path.join(out, "????-??.jsonl")):
        for line in open(f, encoding="utf-8"):
            try:
                r = json.loads(line)
                seen.add((r["k"], r["s"], r["id"]))
            except (ValueError, KeyError):
                pass
    new = 0
    for r in sorted(rows, key=lambda r: r["t"] or ""):
        key = (r["k"], r["s"], r["id"])
        if key in seen or not r["t"]:
            continue
        seen.add(key)
        with open(os.path.join(out, r["t"][:7] + ".jsonl"), "a", encoding="utf-8") as fh:
            fh.write(json.dumps(r, ensure_ascii=False, separators=(",", ":")) + "\n")
        new += 1
    return new


def main(argv):
    try:
        transcript, out = None, None
        if "--transcript" in argv:
            transcript = argv[argv.index("--transcript") + 1]
        elif not sys.stdin.isatty():
            transcript = (json.loads(sys.stdin.read() or "{}")).get("transcript_path")
        root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
        out = argv[argv.index("--out") + 1] if "--out" in argv else os.path.join(root, "docs", "usage")
        if transcript and os.path.isfile(transcript):
            append(collect(transcript), out)
    except Exception as e:  # a measurement must never break a session
        print("usage_log: %s" % e, file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
