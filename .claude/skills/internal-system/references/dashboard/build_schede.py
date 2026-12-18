"""Build the schede/repo, schede/skill, schede/regole documents for «Le mie cose».

Usage: python3 build_schede.py <repo_root> <out_dir>
Sources: docs/schede.json (the only source: rows and votes of every scheda)
+ ChatGPT/VOTI_<scheda>.json (ChatGPT's blind votes and reasons, optional).
Votes follow .claude/skills/internal-system/references/rules/voto.md.
Writes <out_dir>/<scheda>.json, each a database document {righe:[...], at}; mappa.json (from docs/mappa.json via mappa_check.py) also has `aree`.
"""
import datetime
import json
import os
import sys

import direction
import mappa_check

PREFIX = {"rules/": ".claude/skills/internal-system/references/rules/",
          "decisions/": "docs/decisions/"}


def proposed(row):
    v = min(row["voto"], row["fit"], row.get("formato", 100))
    return "tieni" if v >= 70 else "elimina" if v < 35 else "da ricategorizzare"


def source_exists(root, fonte):
    """None when fonte is not a repo path (e.g. «Project manager · regole»)."""
    path = fonte.split(":")[0].strip("`")
    if " " in path:
        return None
    for short, full in PREFIX.items():
        if path.startswith(short):
            path = full + path[len(short):]
    if path.startswith("docs/decisions/") and not path.endswith(".md"):
        num = path.rsplit("/", 1)[1]
        return any(f.startswith(num) for f in os.listdir(os.path.join(root, "docs/decisions")))
    return any(os.path.exists(os.path.join(root, p, path)) for p in ("", ".claude/skills/"))


def check_sources(root, rows):
    for row in rows:
        if source_exists(root, row.get("fonte", "")) is False:
            row["nota"] = "file non più nel repo · " + row.get("nota", "")
            row["fit"] = min(row.get("fit", row["voto"]), 30)


def main(root, out):
    src = json.load(open(os.path.join(root, "docs/schede.json"), encoding="utf-8"))
    at = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M")
    seen, schede = set(), {"repo": src["repo"], "skill": src["skill"], "regole": []}
    for r in src["regole"]:
        if r["id"] in seen:
            continue
        seen.add(r["id"])
        schede["regole"].append(r)
    os.makedirs(out, exist_ok=True)
    counts = {k: len(v) for k, v in schede.items()}
    mappa = mappa_check.build(root, counts)
    mappa["at"] = at
    print("mappa", len(mappa["righe"]), "unità,", len(mappa["aree"]), "aree")
    gpts = {}
    for name, rows in schede.items():
        gpt = gpts[name] = gpt_votes(root, name)
        for r in rows:
            r.update(src.get("voti", {}).get(r["id"], {}))
            r.setdefault("fit", r["voto"])
            if r.get("madre"):  # copy of another rule: voto.md check 2
                r["fit"] = min(r["fit"], 60)
        if name == "regole":
            check_sources(root, rows)
        for r in rows:
            for k in ("voto", "fit", "formato"):
                if r["id"] in gpt and k in gpt[r["id"]]:
                    r[k + "_gpt"] = int(gpt[r["id"]][k])
            if gpt.get(r["id"], {}).get("motivo"):
                r["motivo_gpt"] = gpt[r["id"]]["motivo"]
            r["proposto"] = proposed(r)
    # computed fields (efficienza, tetto d'uso, punti, priorità, direzione): direction.py, zero AI
    tracked = mappa_check.tracked(root) or []
    direction.enrich(root, schede, [u for u in mappa["righe"] if "voto" in u], mappa_check.load(root).get("obiettivo_ora", []), tracked)
    for name, rows in list(schede.items()) + [("mappa", mappa["righe"])]:
        doc = {"righe": rows, "at": at}
        if name == "mappa":
            doc["aree"] = mappa["aree"]
        with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
            json.dump(doc, f, ensure_ascii=False)
        if name != "mappa":
            print(name, len(rows), "righe,", sum(min(r["voto"], r["fit"], r.get("formato", 100)) < 90 for r in rows), "sotto 90,",
                  len(gpts[name]), "voti ChatGPT")


def gpt_votes(root, name):
    """ChatGPT/VOTI_<scheda>*.json (e.g. VOTI_regole.json, VOTI_regole_20261217.json): [{id, voto, fit, formato, motivo}].
    Files are read in name order, a later file overrides an earlier one for the same id; motivo becomes motivo_gpt."""
    out = {}
    for fn in sorted(os.listdir(os.path.join(root, "ChatGPT"))):
        if fn.startswith("VOTI_%s" % name) and fn.endswith(".json") and fn[len("VOTI_%s" % name)] in "._":
            for r in json.load(open(os.path.join(root, "ChatGPT", fn), encoding="utf-8")):
                if "id" in r:
                    out.setdefault(r["id"], {}).update(r)
    return out


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
