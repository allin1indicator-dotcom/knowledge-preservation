"""Embed adozione.json into report.html -> index.html. Usage: python3 render_report.py <adozione.json> <out index.html>
Fixed method scores come from features.md («Maturità»); the verdict is computed here, never typed by hand."""
import json
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent / "schema"))
from validate import check

CORE = {1, 2, 4}              # Brief, Changelog, Regole stabili
OUT = {11}                    # Adopt: not part of the comparison
STEP, TH_YES, TH_PART, TH_NEAR = 5, 25, 10, 75


def judge(conv, near, yes=TH_YES, part=TH_PART):
    if conv >= yes:
        return "conviene"
    if conv >= part:
        return "conviene in parte"
    return "già allineato" if near >= TH_NEAR else "non conviene"


def stable(rows, conf, near):
    """Same label with unweighted gaps and with both thresholds moved by ±5? If not, the verdict is sensitive to provisional choices."""
    labels = set()
    for core_w in (2, 1):
        w = [core_w if r["n"] in CORE else 1 for r in rows]
        gap = sum(wi * max(0, r["sistema"] - r["progetto"]) for wi, r in zip(w, rows)) / max(sum(w), 1)
        c = max(0, min(100, round(gap - STEP * conf)))
        for d in (-5, 0, 5):
            labels.add(judge(c, near, TH_YES + d, TH_PART + d))
    return len(labels) == 1


def maturity():
    text = (here.parent / "features.md").read_text(encoding="utf-8")
    m = {int(n): int(v) for n, v in re.findall(r"^\| (\d+) \|[^\n]*\| (\d+) \|$", text, re.M)}
    if len(m) != 12:
        sys.exit(f"features.md: {len(m)} voti «Maturità» trovati, ne servono 12")
    return m


def lint(data):
    """Warn (never block) when free text contradicts the numbers in `metrics`."""
    m = data.get("metrics") or {}
    texts = [data["verdict"].get("reason", ""), data["verdict"].get("cost", "")] + data.get("offers", []) + data.get("plan", [])
    for r in data["rows"]:
        texts += [r.get(k, "") for k in ("equivalente", "guadagno", "perdita", "lacuna", "conflitto")]
    out = []
    for t in texts:
        for a, b in re.findall(r"(\d+) su (\d+)", t):
            if "prs_checked" in m and int(b) == m["prs_checked"] and int(a) != m.get("prs_conformant"):
                out.append(f"«{a} su {b}» ma i numeri dicono {m.get('prs_conformant')} su {m['prs_checked']} (misure diverse? dillo nel testo)")
        if re.search(r"(più )?nuov[ao] in alto", t) and m.get("diary_newest_on_top") is False:
            out.append("il testo dice «nuova in alto» ma lo script dice di no")
    for o in out:
        print("[adozione] avviso:", o, file=sys.stderr)


def main(src, dst):
    data = json.loads(Path(src).read_text(encoding="utf-8"))
    mat = maturity()
    problems = []
    for r in data.get("rows", []):
        if isinstance(r.get("n"), int) and r["n"] in mat:
            r["sistema"] = mat[r["n"]]
        if r.get("conflitto") and "conflitto_tipo" not in r:
            problems.append(f"riga {r.get('n')}: c'è un conflitto senza «conflitto_tipo» (nome | vero)")
    if problems:
        sys.exit("[adozione] " + "; ".join(problems))
    rows = [r for r in data["rows"] if r.get("applicabile", True) and r["n"] not in OUT]
    near = [min(r["progetto"], r["sistema"]) / max(r["sistema"], 1) * 100 for r in rows]
    w = [2 if r["n"] in CORE else 1 for r in rows]
    gap = sum(wi * max(0, r["sistema"] - r["progetto"]) for wi, r in zip(w, rows)) / max(sum(w), 1)
    true_conf = sum(1 for r in rows if r.get("conflitto_tipo") == "vero")
    conv = max(0, min(100, round(gap - STEP * true_conf)))
    v = data["verdict"]
    v["vicinanza"] = round(sum(near) / max(len(near), 1))
    v["convenienza"] = conv
    v["label"] = judge(conv, v["vicinanza"])
    v["stabile"] = stable(rows, true_conf, v["vicinanza"])
    v["score"] = conv
    check("adozione", data)
    lint(data)
    payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
    html = (here / "report.html").read_text(encoding="utf-8").replace("__DATA__", payload, 1)
    Path(dst).write_text(html, encoding="utf-8")
    print(f"wrote {dst} ({len(html)//1024} KB): convenienza {conv}, vicinanza {v['vicinanza']}, {v['label']}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
