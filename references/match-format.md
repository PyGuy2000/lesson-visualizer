# match.json format

This file holds the judgement in Step 3. `scripts/merge.py` does the rest. Each entry below is a decision, so log the unsure ones in the review.

```json
{"meta": {"title":"", "name":"", "tagline":"", "diagramLabel":"", "key":"", "blueprint":true, "codeRoots":["src"]},
 "born": {"part-or-chip-id": 2},
 "chg": {"part-id": {"3": "what this lesson changed"}},
 "names": {"Name a lesson uses": "part-id"},
 "dropParts": ["part-id"],
 "dropLinks": ["a>b"],
 "moveParts": {"part-id": "zone-id"},
 "zones": {"zone-id": {"col":1, "row":0, "label":"NEW NAME", "stack":{"from":6}}}}
```

- `born`: every part needs a lesson. A chip with no entry takes its group's first lesson.
- `names`: map every name in the lesson notes. `merge.py` lists the ones you missed. A name with no real part stays unmapped and goes to "Lesson claims with no code".
- `dropParts`, `dropLinks`: trim to keep the diagram readable. Aim for 60 links at most, and keep the links the lessons teach.
- Flows come from the links between the parts in focus. Edit `tour.json` afterwards if a beat needs a different path.
