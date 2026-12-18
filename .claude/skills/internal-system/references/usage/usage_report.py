#!/usr/bin/env python3
"""Episodes and aggregates of extra token consumption, from docs/usage/*.jsonl (written by usage_log.py). Zero AI.

Usage: usage_report.py [--root .] [--html docs/usage/report.html] [--eff]
Episode = prompts of one task in one session, from the first prompt to the end of the turn that pushed (or the last turn).
  initial    = rows up to the first delivered result (first end_turn)  ·  additional = everything after, until the episode closes
  A prompt starts a new episode when: gap > gap_hours · after a push (unless a short fix within reopen_hours) · disjoint task IDs ·
  another skill (close-session stays in the episode). Task IDs and skill come from the prompt; fix = short prompt with a correction marker.
Activity = tipo (skill, «altro», «libera») / variante (area of the first task ID, «-»). Lists: taxonomy.json.
Units = tokens weighted like prices.json (input-equivalent). Cost in USD only if prices.json has usd_per_mtok for the model.
Quality: all token numbers are measured (transcript usage). Subagent rows outside any episode are «non attribuibili».
esito: «raggiunto» = a git push attempt in the episode; else «non_rilevato» (analysis tasks end without a push).
"""
import collections
import datetime
import glob
import html
import json
import os
import statistics
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CFG = json.load(open(os.path.join(HERE, "taxonomy.json"), encoding="utf-8"))
PR = json.load(open(os.path.join(HERE, "prices.json"), encoding="utf-8"))
COMP = ("in", "c5", "c1", "cr", "out")


def ts(s):
    return datetime.datetime.fromisoformat(s.replace("Z", "+00:00"))


def weight(r):
    return sum(r[c] * PR["weights"][c] for c in COMP)


def usd(r):
    p = PR["usd_per_mtok"].get(r.get("m"))
    return sum(r[c] * p.get(c, 0) for c in COMP) / 1e6 if p else None


def load(root):
    rows = []
    for f in sorted(glob.glob(os.path.join(root, "docs", "usage", "????-??.jsonl"))):
        for line in open(f, encoding="utf-8"):
            try:
                rows.append(json.loads(line))
            except ValueError:
                pass
    return rows


def new_ep(session, n, t):
    return {"id": "%s-%d" % (session[:8], n), "session": session, "start": t, "end": t, "ids": set(), "skill": None,
            "prompts": 0, "fixes": 0, "push": False, "closed": False, "rows": [], "first_end": None}


def starts_new(ep, u):
    gap = (ts(u["t"]) - ts(ep["end"])).total_seconds() / 3600
    if gap > CFG["gap_hours"]:
        return True
    if u["skill"] in CFG["same_episode_skills"]:
        return False
    if ep["closed"]:
        return not (u["fix"] and gap <= CFG["reopen_hours"])
    if ep["ids"] and u["ids"] and not (ep["ids"] & set(u["ids"])):
        return True
    return bool(u["skill"] and ep["skill"] and u["skill"] != ep["skill"])


def build_episodes(rows):
    by_session = collections.defaultdict(list)
    for r in rows:
        by_session[r["s"]].append(r)
    eps, orphans = [], []
    for s, rs in by_session.items():
        rs.sort(key=lambda r: r["t"])
        cur, n = None, 0
        for r in (r for r in rs if not r["sc"]):
            if r["k"] == "u" and (cur is None or starts_new(cur, r)):
                n += 1
                cur = new_ep(s, n, r["t"])
                eps.append(cur)
            elif cur is None:
                n += 1
                cur = new_ep(s, n, r["t"])
                eps.append(cur)
            if r["k"] == "u":
                cur["prompts"] += 1
                cur["fixes"] += r["fix"] if cur["prompts"] > 1 else 0
                cur["ids"] |= set(r["ids"])
                cur["skill"] = cur["skill"] or r["skill"]
                cur["closed"] = False
            else:
                cur["rows"].append(r)
                cur["skill"] = cur["skill"] or r.get("skill")
                cur["push"] = cur["push"] or bool(r["push"])
                if r["end"]:
                    cur["first_end"] = cur["first_end"] or r["t"]
                    cur["closed"] = cur["push"]
            cur["end"] = r["t"]
        mine = [e for e in eps if e["session"] == s]
        for r in (r for r in rs if r["sc"]):
            home = [e for e in mine if e["start"] <= r["t"] <= e["end"]]
            (home[-1]["rows"] if home else orphans).append(r)
    return eps, orphans


def summarize(ep):
    """Split rows into initial/additional and total the components."""
    z = lambda: {c: 0 for c in COMP}
    ep["init"], ep["add"], ep["models"], ep["sub_w"], ep["usd"] = z(), z(), collections.Counter(), 0.0, 0.0
    ep["usd_missing"] = False
    for r in ep["rows"]:
        part = "init" if (ep["first_end"] is None or r["t"] <= ep["first_end"]) else "add"
        for c in COMP:
            ep[part][c] += r[c]
        w = weight(r)
        ep["models"][r["m"] or "?"] += w
        ep["sub_w"] += w if r["sc"] else 0
        u = usd(r)
        if u is None:
            ep["usd_missing"] = True
        else:
            ep["usd"] += u
    ep["w_init"] = sum(ep["init"][c] * PR["weights"][c] for c in COMP)
    ep["w_add"] = sum(ep["add"][c] * PR["weights"][c] for c in COMP)
    ep["w"] = ep["w_init"] + ep["w_add"]
    ep["share"] = ep["w_add"] / ep["w"] if ep["w"] else 0.0
    ep["tipo"] = ep["skill"] if ep["skill"] in CFG["skills"] else ("altro" if ep["skill"] else "libera")
    first = sorted(ep["ids"])
    ep["variante"] = next((i.rsplit("-", 1)[0] for i in first), "-")
    ep["esito"] = "raggiunto" if ep["push"] else "non_rilevato"
    ep["aperto"] = ep["first_end"] is None
    ep["week"] = ts(ep["start"]).strftime("%G-W%V")


def aggregate(eps):
    groups = collections.defaultdict(list)
    for e in eps:
        groups[(e["tipo"], e["variante"])].append(e)
    out = []
    fl = CFG["flag"]
    ids_seen = collections.defaultdict(list)
    for e in eps:
        for i in e["ids"]:
            ids_seen[i].append(e["id"])
    for (tipo, var), es in groups.items():
        ws = [e["w"] for e in es]
        med = statistics.median(ws)
        mad = statistics.median([abs(w - med) for w in ws])
        limit = med + 3 * mad if mad else 2 * med
        for e in es:
            e["anomaly"] = len(es) >= 5 and e["w"] > limit
            e["repeat"] = sorted(i for i in e["ids"] if len(ids_seen[i]) > 1)
        cum_add = sum(e["w_add"] for e in es)
        g = {"tipo": tipo, "var": var, "n": len(es), "mean": statistics.mean(ws), "median": med,
             "mean_add": statistics.mean([e["w_add"] for e in es]), "cum": sum(ws), "cum_add": cum_add,
             "share": cum_add / sum(ws) if sum(ws) else 0.0, "usd": None if any(e["usd_missing"] for e in es) else sum(e["usd"] for e in es),
             "eps": sorted(es, key=lambda e: e["start"]), "ok": sum(e["push"] for e in es)}
        g["flag"] = g["n"] >= fl["min_episodes"] and g["share"] >= fl["min_additional_share"] and cum_add >= fl["min_cumulative_additional"]
        weeks = collections.defaultdict(list)
        for e in es:
            weeks[e["week"]].append(e)
        g["trend"] = {w: (len(v), sum(x["w_add"] for x in v) / max(1, sum(x["w"] for x in v))) for w, v in sorted(weeks.items())}
        out.append(g)
    return sorted(out, key=lambda g: -g["cum_add"])


def k(x):
    return "%.0fk" % (x / 1000)


def text(groups, orphans):
    lines = ["attività (tipo/variante) · n · mediana · aggiuntivi medi · quota aggiuntiva · cumulato (unità)"]
    for g in groups:
        lines.append("%s%s/%s · %d · %s · %s · %d%% · %s%s" % ("⚠ " if g["flag"] else "", g["tipo"], g["var"], g["n"], k(g["median"]),
                                                              k(g["mean_add"]), round(100 * g["share"]), k(g["cum"]), "" if g["usd"] is None else " · $%.2f" % g["usd"]))
    if orphans:
        lines.append("non attribuibili: %d righe subagent, %s unità" % (len(orphans), k(sum(weight(r) for r in orphans))))
    return "\n".join(lines)


def eff_lines(groups):
    return ["EFF proposta · %s/%s · quota aggiuntiva %d%% su %d episodi (aggiuntivi medi %s unità, cumulato %s) · risparmio: da misurare · episodi: %s"
            % (g["tipo"], g["var"], round(100 * g["share"]), g["n"], k(g["mean_add"]), k(g["cum_add"]), ", ".join(e["id"] for e in g["eps"] if e["w_add"]))
            for g in groups if g["flag"]]


def page(groups, orphans):
    e = html.escape
    cell = lambda r: "<td>%s</td>" % r
    h = ["<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Consumo aggiuntivo</title>",
         "<style>body{font:15px system-ui;margin:16px;max-width:1100px}table{border-collapse:collapse;width:100%;margin:8px 0}td,th{border:1px solid #ccc;padding:4px 6px;text-align:right}td:first-child,th:first-child{text-align:left}.f{background:#fde7e7}summary{cursor:pointer;font-weight:600;margin:6px 0}</style>",
         "<h1>Consumo aggiuntivo per attività</h1><p>Unità = token pesati come l'input (<code>prices.json</code>). Iniziale = fino al primo risultato consegnato; aggiuntivo = dopo, fino alla chiusura. Dati misurati dai transcript.</p>",
         "<table><tr><th>Attività<th>n<th>mediana<th>aggiuntivi medi<th>quota agg.<th>cumulato<th>agg. cumulato<th>costo</tr>"]
    for g in groups:
        h.append("<tr class='%s'><td>%s/%s%s</tr>" % ("f" if g["flag"] else "", e(g["tipo"]), e(g["var"]), "".join(cell(x) for x in (
            "", g["n"], k(g["median"]), k(g["mean_add"]), "%d%%" % round(100 * g["share"]), k(g["cum"]), k(g["cum_add"]),
            "n/d" if g["usd"] is None else "$%.2f" % g["usd"]))))
    h.append("</table>")
    for g in groups:
        h.append("<details%s><summary>%s/%s · %d episodi · trend %s</summary><table><tr><th>Episodio<th>data<th>in<th>cache scritta 5m<th>cache scritta 1h<th>cache letta<th>out<th>iniziale<th>aggiuntivo<th>quota<th>esito<th>note</tr>" % (
            " open" if g["flag"] else "", e(g["tipo"]), e(g["var"]), g["n"], e(", ".join("%s %d%%" % (w, round(100 * v[1])) for w, v in list(g["trend"].items())[-6:]))))
        for x in g["eps"]:
            tot = {c: x["init"][c] + x["add"][c] for c in COMP}
            note = ", ".join(filter(None, ["anomalia" if x["anomaly"] else "", "ripetuto: " + ",".join(x["repeat"]) if x["repeat"] else "", "aperto" if x["aperto"] else "",
                                           "subagent %d%%" % round(100 * x["sub_w"] / x["w"]) if x["sub_w"] and x["w"] else "", "correzioni %d" % x["fixes"] if x["fixes"] else ""]))
            h.append("<tr><td>%s%s</tr>" % (e(x["id"]), "".join(cell(v) for v in (x["start"][:10], tot["in"], tot["c5"], tot["c1"], tot["cr"], tot["out"], k(x["w_init"]), k(x["w_add"]),
                                                                            "%d%%" % round(100 * x["share"]), x["esito"], e(note)))))
        h.append("</table></details>")
    if orphans:
        h.append("<p>Non attribuibili: %d righe di subagent fuori da ogni episodio (%s unità).</p>" % (len(orphans), k(sum(weight(r) for r in orphans))))
    return "\n".join(h)


def main(argv):
    root = argv[argv.index("--root") + 1] if "--root" in argv else "."
    eps, orphans = build_episodes(load(root))
    for e in eps:
        summarize(e)
    groups = aggregate(eps)
    if "--html" in argv:
        path = argv[argv.index("--html") + 1]
        open(path, "w", encoding="utf-8").write(page(groups, orphans))
    if "--eff" in argv:
        print("\n".join(eff_lines(groups)) or "nessuna attività sopra soglia")
    else:
        print(text(groups, orphans))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
