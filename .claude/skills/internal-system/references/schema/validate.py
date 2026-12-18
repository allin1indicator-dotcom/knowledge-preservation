"""Validate a JSON file against a schema of this folder.
CLI:  python3 validate.py <adozione> <file.json>   (exit 1 with a list of errors)
API:  from validate import check; check("adozione", data)    (raises SystemExit with the errors)
Uses `jsonschema` when installed; otherwise a small built-in checker (type, enum, required, properties,
additionalProperties, items, minItems/maxItems, minimum/maximum, minLength, pattern)."""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TYPES = {"object": dict, "array": list, "string": str, "boolean": bool, "integer": int, "number": (int, float)}


def _is(v, t):
    if t in ("integer", "number") and isinstance(v, bool):
        return False
    return isinstance(v, TYPES[t])


def _walk(v, s, path, errs):
    t = s.get("type")
    if t and not any(_is(v, x) for x in ([t] if isinstance(t, str) else t)):
        errs.append(f"{path}: atteso {t}"); return
    if "enum" in s and v not in s["enum"]:
        errs.append(f"{path}: valore tra {s['enum']}")
    if isinstance(v, str):
        if len(v) < s.get("minLength", 0): errs.append(f"{path}: vuoto")
        if "pattern" in s and not re.search(s["pattern"], v): errs.append(f"{path}: formato non valido ({s['pattern']})")
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        if "minimum" in s and v < s["minimum"]: errs.append(f"{path}: minimo {s['minimum']}")
        if "maximum" in s and v > s["maximum"]: errs.append(f"{path}: massimo {s['maximum']}")
    if isinstance(v, list):
        if len(v) < s.get("minItems", 0): errs.append(f"{path}: servono almeno {s['minItems']} elementi")
        if len(v) > s.get("maxItems", 10**9): errs.append(f"{path}: al massimo {s['maxItems']} elementi")
        for i, x in enumerate(v):
            if "items" in s: _walk(x, s["items"], f"{path}[{i}]", errs)
    if isinstance(v, dict):
        for k in s.get("required", []):
            if k not in v: errs.append(f"{path}: manca «{k}»")
        props = s.get("properties", {})
        for k, x in v.items():
            if k in props: _walk(x, props[k], f"{path}.{k}", errs)
            elif s.get("additionalProperties") is False: errs.append(f"{path}: campo sconosciuto «{k}»")
            elif isinstance(s.get("additionalProperties"), dict): _walk(x, s["additionalProperties"], f"{path}.{k}", errs)


def errors(name, data):
    schema = json.loads((HERE / f"{name}.schema.json").read_text(encoding="utf-8"))
    try:
        import jsonschema
        return [f"${''.join(f'.{p}' if isinstance(p, str) else f'[{p}]' for p in e.absolute_path)}: {e.message[:140]}"
                for e in sorted(jsonschema.Draft202012Validator(schema).iter_errors(data), key=lambda e: list(map(str, e.absolute_path)))]
    except ImportError:
        errs = []; _walk(data, schema, "$", errs); return errs


def check(name, data):
    errs = errors(name, data)
    if errs:
        sys.exit(f"[schema {name}] {len(errs)} errori:\n  " + "\n  ".join(errs[:20]))


def assert_all(checks):
    """Stop a script when a value does not add up. checks: [(message, bool)]; exits with the failed messages."""
    bad = [m for m, ok in checks if not ok]
    if bad:
        sys.exit(f"[assert] {len(bad)} controlli falliti:\n  " + "\n  ".join(bad))


if __name__ == "__main__":
    if len(sys.argv) != 3 or not (HERE / f"{sys.argv[1]}.schema.json").exists():
        sys.exit("uso: validate.py <adozione> <file.json>")
    check(sys.argv[1], json.loads(Path(sys.argv[2]).read_text(encoding="utf-8")))
    print(f"[schema {sys.argv[1]}] ok")
