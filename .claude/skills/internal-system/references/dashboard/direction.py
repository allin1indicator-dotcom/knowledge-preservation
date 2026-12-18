"""Zero-AI computed fields of the «Mappa»: efficienza, tetto d'uso, punti, peso, priorità, convenienza, direzione automatica.

Rules: .claude/skills/internal-system/references/rules/voto.md (sections «efficienza», «Tetto d'uso»,
«Direzione automatica», «Priorità e convenienza»). Called by build_schede.py for every row of repo, skill, regole and mappa.
Rich's votes live in the database, so the page recomputes punti/priorità/convenienza with them from the fields written here.
"""
import math
import os
import re

CAP_USE = 85
ONE_SHOT_COST = 30000
ANCHORS = [(0, 100), (300, 95), (1000, 90), (3000, 80), (10000, 65), (30000, 45)]
SKILLS = ".claude/skills/"
REF = SKILLS + "internal-system/references/"
# repo row id -> (path, first N lines read by the hook, or None for the whole file); absent = no text for a model
REPO_SRC = {
    "claude-md": ("CLAUDE.md", None), "roadmap": ("ROADMAP.md", 20), "changelog": ("CHANGELOG.md", 20),
    "readme": ("README.md", None), "pr-template": (".github/pull_request_template.md", None),
    "chatgpt-readme": ("ChatGPT/README.md", None), "chatgpt-d1-d18": ("ChatGPT/RISPOSTE_PROPRIETARIO_D1-D18.md", None),
    "decisions": ("docs/decisions/", None), "ideas": ("docs/ideas/", None), "origins": ("docs/origins.md", None),
    "regole-md": ("docs/regole.md", None),
    "projects": ("projects/", None), "profile": ("profile/", None),
}
SKILL_DIRS = {"is-4d": REF + "4d/", "is-rules": REF + "rules/", "is-templates": REF + "templates/",
              "is-videos": REF + "videos/", "is-dashboard": REF + "dashboard/"}  # md only (scripts are not read)
NO_TEXT_SKILLS = {"is-hooks", "is-measure", "is-schema"}  # scripts and schemas: executed, never read by a model
REF_EXCLUDE = ("CHANGELOG.md", "docs/schede.json", "docs/mappa.json", "ChatGPT/", "docs/backup/")


def _read(root, path):
    try:
        return open(os.path.join(root, path), encoding="utf-8", errors="ignore").read()
    except OSError:
        return ""


def words(root, path, first=None):
    """Words of a file, a directory of .md/.json/.txt files, or the first `first` lines of a file."""
    full = os.path.join(root, path)
    if path.endswith("/"):
        total = 0
        for dp, _, fns in os.walk(full):
            for fn in fns:
                if fn.endswith((".md", ".json", ".txt")):
                    total += len(_read(root, os.path.relpath(os.path.join(dp, fn), root)).split())
        return total
    text = _read(root, path)
    if first:
        text = "\n".join(text.split("\n")[:first])
    return len(text.split())


def freq(path):
    """Frequency from position: every session 1, on request 0.2."""
    return 1.0 if path == "CLAUDE.md" or path.startswith("profile/") or path in ("ROADMAP.md", "CHANGELOG.md") else 0.2


def skill_tokens(root, name):
    text = _read(root, SKILLS + name + "/SKILL.md")
    m = re.search(r"^description:\s*(.*)$", text, re.M)
    desc = len(m.group(1).split()) if m else 0
    body = len(text.split()) - desc
    return 1.5 * (desc * 1.0 + max(body, 0) * 0.2)


def tokens_per_use(root, row, scheda):
    """(tokens or None, source words) for a row; None = the unit passes no text to a model («—»)."""
    rid = row["id"]
    if scheda == "repo":
        if rid not in REPO_SRC:
            return None, 0
        path, first = REPO_SRC[rid]
        w = words(root, path, first)
        return 1.5 * w * freq(path), w
    if scheda == "skill":
        if rid in NO_TEXT_SKILLS:
            return None, 0
        if rid == "is-core":
            w = len(_read(root, SKILLS + "internal-system/SKILL.md").split())
            refs = os.path.join(root, REF)
            w2 = sum(len(_read(root, REF + f).split()) for f in os.listdir(refs) if f.endswith(".md"))
            return skill_tokens(root, "internal-system") + 1.5 * w2 * 0.2, w + w2
        if rid in SKILL_DIRS:
            path = SKILL_DIRS[rid]
            w = words(root, path)
            return 1.5 * w * 0.2, w
        w = len(_read(root, SKILLS + rid + "/SKILL.md").split())
        return skill_tokens(root, rid), w
    return None, 0


def efficiency(tokens):
    if tokens is None:
        return None
    if tokens <= 0:
        return 100
    for (t0, v0), (t1, v1) in zip(ANCHORS, ANCHORS[1:]):
        if tokens <= t1:
            return int(math.floor(v0 + (v1 - v0) * (tokens - t0) / (t1 - t0)))
    return 25


def points(dims):
    d = [x for x in dims if x is not None]
    return (sum(d) // len(d), min(d)) if d else (None, None)


def direction(row, dims, tetto_only):
    names = ["voto", "fit", "formato", "efficienza"]
    if tetto_only:
        return "verifica in uso: usala in un caso reale e scrivi la prova in `uso`"
    live = [(v, i) for i, v in enumerate(dims) if v is not None]
    v, i = min(live)
    name = names[i]
    target = "≥ 90" if min(x for x, _ in live) < 90 else "≥ 95"
    if name == "formato":
        why = row.get("fm") or row.get("nota")
    elif name == "efficienza":
        why = "%d token per uso: togli ripetizioni o sposta il lavoro a uno script" % row.get("token_uso", 0)
    else:
        why = row.get("nota") or row.get("motivo_gpt")
    return "%s da %d a %s: %s" % (name, v, target, why or "motivo non scritto: da motivare")


def count_refs(root, files, key):
    if not key:
        return 0
    n = 0
    for f in files:
        if f.startswith(REF_EXCLUDE) or f in REF_EXCLUDE:
            continue
        if key in files[f]:
            n += 1
    return n


def enrich(root, schede, mappa, obiettivo_ora, tracked_files):
    """schede: {name: rows}; mappa: rows of the mappa scheda. Adds computed fields in place."""
    files = {}
    for f in tracked_files:
        if f.endswith((".md", ".json", ".txt", ".sh", ".py", ".yml", ".yaml")):
            files[f] = _read(root, f)
    host, host_scheda = {}, {}
    for name in ("repo", "skill"):
        for r in schede.get(name, []):
            host[r["id"]] = r
            host_scheda[r["id"]] = name
    for name, rows in list(schede.items()) + [("mappa", mappa)]:
        for r in rows:
            if "voto" not in r:  # unit not voted yet: counts as A, no computed fields
                continue
            tok, w = (None, 0)
            if name in ("repo", "skill"):
                tok, w = tokens_per_use(root, r, name)
            elif name == "regole":
                h = host.get(r.get("file"))
                if h is not None:
                    tok, w = tokens_per_use(root, h, host_scheda[h["id"]])
            else:  # mappa unit: its source file, or the page prompt
                fonte = r.get("fonte")
                if r.get("prompt_parole"):
                    tok, w = 1.5 * r["prompt_parole"] * 0.2, r["prompt_parole"]
                elif fonte and not fonte.endswith("/"):
                    first = 20 if fonte == "ROADMAP.md" else None
                    w = words(root, fonte, first)
                    tok = 1.5 * w * (0.2 if fonte.endswith("SKILL.md") else freq(fonte))
            r["token_uso"] = int(tok) if tok is not None else None
            r["efficienza"] = efficiency(tok)
            raw = r["voto"]
            fit = r.get("fit", raw)
            tetto = (not r.get("uso")) and raw > CAP_USE
            capped = min(raw, CAP_USE) if not r.get("uso") else raw
            eff = r["efficienza"]
            p, mn = points([capped, fit, r.get("formato"), eff])
            pst, mnst = points([raw, fit, r.get("formato"), eff])
            r.update({"tetto_uso": tetto, "punti": p, "minimo": mn, "punti_senza_tetto": pst, "minimo_senza_tetto": mnst})
            # refs: citations of the unit's file / name in other tracked files (rules inherit from their host row)
            key = None
            src = r if name != "regole" else host.get(r.get("file"), r)
            fonte = src.get("fonte") or ""
            if name == "repo":
                key = os.path.basename(REPO_SRC[src["id"]][0].rstrip("/")) if src["id"] in REPO_SRC else src.get("nome")
            elif name == "skill":
                key = {"is-core": "internal-system", "is-4d": "4d/", "is-rules": "rules/", "is-templates": "templates/",
                       "is-videos": "videos/", "is-dashboard": "dashboard/", "is-hooks": "hooks/",
                       "is-measure": "measure/", "is-schema": "schema/"}.get(src["id"], src["id"])
            else:
                key = os.path.basename(fonte) if fonte else "`%s`" % r["id"]
                if name == "regole" and r.get("file") in host:
                    key = {"claude-md": "CLAUDE.md"}.get(r["file"], key)
            refs = min(8, count_refs(root, files, key)) if key else 0
            r["riferimenti"] = refs
            area = r.get("area") or r.get("cat") or (host.get(r.get("file")) or {}).get("cat")
            area_ora = 0.5 if area in obiettivo_ora else 0
            r["peso_base"] = 1 + 0.25 * refs + area_ora
            dist = max(95 - (p or 0), 90 - (mn or 0), 0) if p is not None else 0
            r["distanza"] = dist
            r["priorita_base"] = round(dist * r["peso_base"], 1)
            r["costo_ciclo"] = ONE_SHOT_COST + int(1.5 * (w if w else 2000))
            r["convenienza_base"] = min(100, int(5 * r["priorita_base"] * ONE_SHOT_COST / r["costo_ciclo"]))
            candidate = p is not None and p >= 95 and mn >= 90
            only_cap = tetto and pst is not None and pst >= 95 and mnst >= 90 and not candidate
            dims = [capped, fit, r.get("formato"), eff]
            r["direzione"] = None if candidate or p is None else direction(r, dims, only_cap)
    return schede, mappa
