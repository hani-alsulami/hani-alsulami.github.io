#!/usr/bin/env python3
"""Build data/attack-matrix.json: the MITRE ATT&CK Enterprise matrix
(tactics in matrix order, techniques with their sub-techniques) for
detection-engineer.html. Standard library only."""
import datetime
import json
import sys
import urllib.request
from pathlib import Path

URL = "https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json"
OUT = Path(__file__).resolve().parent.parent / "data" / "attack-matrix.json"


def ext_id(obj):
    for ref in obj.get("external_references", []):
        if ref.get("source_name") == "mitre-attack":
            return ref.get("external_id"), ref.get("url")
    return None, None


def live(obj):
    return not obj.get("revoked") and not obj.get("x_mitre_deprecated")


def main(src=None):
    if src:
        with open(src) as f:
            bundle = json.load(f)
    else:
        with urllib.request.urlopen(URL, timeout=120) as r:
            bundle = json.load(r)
    objs = [o for o in bundle["objects"] if live(o)]
    by_id = {o["id"]: o for o in objs}
    matrix = next(o for o in objs if o["type"] == "x-mitre-matrix")
    version = next((o.get("x_mitre_version") for o in objs if o["type"] == "x-mitre-collection"), None)

    tactics = []
    for ref in matrix["tactic_refs"]:
        t = by_id.get(ref)
        if not t:
            continue
        tid, url = ext_id(t)
        tactics.append({"id": tid, "name": t["name"], "short": t["x_mitre_shortname"], "url": url, "techniques": []})
    by_short = {t["short"]: t for t in tactics}

    parents, subs = {}, {}
    for o in objs:
        if o["type"] != "attack-pattern":
            continue
        tid, url = ext_id(o)
        if not tid:
            continue
        item = {"id": tid, "name": o["name"], "url": url}
        if o.get("x_mitre_is_subtechnique"):
            subs.setdefault(tid.split(".")[0], []).append(item)
        else:
            item["phases"] = [p["phase_name"] for p in o.get("kill_chain_phases", []) if p.get("kill_chain_name") == "mitre-attack"]
            parents[tid] = item

    for tid, item in parents.items():
        sub = sorted(subs.get(tid, []), key=lambda s: s["id"])
        for phase in item["phases"]:
            if phase in by_short:
                entry = {"id": tid, "name": item["name"], "url": item["url"]}
                if sub:
                    entry["sub"] = sub
                by_short[phase]["techniques"].append(entry)
    for t in tactics:
        t["techniques"].sort(key=lambda x: x["name"].lower())

    out = {
        "generated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "source": "MITRE ATT&CK Enterprise (mitre-attack/attack-stix-data)",
        "attack_version": version,
        "tactics": tactics,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    n = len({x["id"] for t in tactics for x in t["techniques"]})
    print(f"{len(tactics)} tactics, {n} techniques -> {OUT}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
