#!/usr/bin/env python3
"""Merge lesson notes, the code map and match.json into tour.json.

  python3 merge.py <work_dir> <match.json> <tour.json>

<work_dir> holds code_map.json and L<n>/notes.json. match.json holds the judgement, see references/match-format.md.
Prints what needs a human eye: names with no part, and parts with no lesson.
"""
import json, pathlib, sys


def main(work_dir, match_path, tour_path):
    work = pathlib.Path(work_dir)
    code = json.loads((work / "code_map.json").read_text())
    match = json.loads(pathlib.Path(match_path).read_text())
    notes = [json.loads(p.read_text()) for p in sorted(work.glob("[LS]*/notes.json"), key=lambda p: int(p.parent.name[1:]))]
    born, chg, names = match["born"], match.get("chg", {}), match.get("names", {})
    drop_parts, drop_links = set(match.get("dropParts", [])), set(match.get("dropLinks", []))

    nodes, unborn = [], []
    def lesson_of(i):
        if i not in born:
            unborn.append(i)
        return born.get(i, len(notes))
    for p in code["parts"]:
        if p["id"] in drop_parts:
            continue
        n = {"id": p["id"], "label": p["label"], "sub": p["sub"], "zone": match.get("moveParts", {}).get(p["id"], p["zone"]),
             "born": lesson_of(p["id"]), "src": p["src"]}
        if p.get("external"):
            n["external"] = True
        if p["id"] in chg:
            n["chg"] = chg[p["id"]]
        nodes.append(n)
    for g in code.get("groups", []):
        items = [i for i in g["items"] if i["id"] not in drop_parts]
        first = min(lesson_of(i["id"]) for i in items)
        nodes.append({"id": g["id"], "label": g["label"], "zone": g["zone"], "born": born.get(g["id"], first), "src": g["src"], "group": True})
        for i in items:
            nodes.append({"id": i["id"], "label": i["label"], "about": i["about"], "parent": g["id"], "born": born[i["id"]] if i["id"] in born else first,
                          "src": g["src"], **({"chg": chg[i["id"]]} if i["id"] in chg else {})})
    by_id = {n["id"]: n for n in nodes}
    owner = lambda i: by_id[i].get("parent", i)

    edges, seen = [], set()
    for l in code["links"]:
        a, b = l["a"], l["b"]
        key = f"{a}>{b}"
        if key in drop_links or a not in by_id or b not in by_id or (owner(a), owner(b)) in seen:
            continue
        seen.add((owner(a), owner(b)))
        edges.append({"id": l["id"], "a": a, "b": b, "born": max(by_id[a]["born"], by_id[b]["born"]), "label": l.get("label", "")})

    zones = []
    for z in code["zones"]:
        members = [n["born"] for n in nodes if n.get("zone") == z["id"]]
        if not members:
            continue
        zone = {"id": z["id"], "label": z["label"], "born": min(members), "col": z["col"], "row": z["row"]}
        zone.update(match.get("zones", {}).get(z["id"], {}))
        zones.append(zone)

    unmatched = {}
    def resolve(name, n):
        target = names.get(name, name if name in by_id else None)
        if target is None:
            unmatched.setdefault(name, set()).add(n)
        return target

    lessons = []
    for n, d in enumerate(notes, 1):
        beats = []
        for b in d["beats"]:
            focus = list(dict.fromkeys(i for i in (resolve(x, n) for x in b.get("parts", [])) if i))
            own = {owner(i) for i in focus}
            usable = lambda e: match["meta"].get("blueprint") and n == 1 or e["born"] <= n
            flow = [e["id"] for e in edges if owner(e["a"]) in own and owner(e["b"]) in own and usable(e)][:6]
            beat = {"t": b["t"], "focus": focus, "flow": flow, "body": b["body"]}
            if b.get("code") and b["code"].get("src"):
                beat["code"] = b["code"]
            beats.append(beat)
        for a in d.get("adds", []):
            resolve(a["name"], n)
        for c in d.get("changes", []):
            resolve(c["name"], n)
        real = [x for x in nodes if not x.get("external") and not x.get("parent")]
        files = [f"+{x['src']}" for x in real if x["born"] == n] + [f"~{x['src']}" for x in real if str(n) in x.get("chg", {})]
        lesson = {"n": n, "short": d["short"], "title": d["title"], "thesis": d["thesis"], "beats": beats,
                  "files": list(dict.fromkeys(files))[:10]}
        for k in ("alt", "date", "url", "stats", "try"):
            if d.get(k):
                lesson[k] = d[k]
        lessons.append(lesson)

    tour = {"meta": match["meta"], "zones": zones, "nodes": nodes, "edges": edges, "lessons": lessons}
    pathlib.Path(tour_path).parent.mkdir(parents=True, exist_ok=True)
    pathlib.Path(tour_path).write_text(json.dumps(tour, indent=1, ensure_ascii=False) + "\n")
    print(f"{len(zones)} zones, {len(nodes)} parts, {len(edges)} links, {len(lessons)} lessons")
    print("parts with no lesson (placed last):", sorted(set(unborn)) or "none")
    print("lesson names with no part:")
    for name, where in sorted(unmatched.items()):
        print(f"  L{sorted(where)}: {name}")


if __name__ == "__main__":
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    main(*sys.argv[1:])
