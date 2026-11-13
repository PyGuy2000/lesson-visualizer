# tour.json format

One JSON object: `{meta, zones, nodes, edges, lessons}`. Never write positions. The build computes them.

## meta
| Field | Required | Meaning |
|---|---|---|
| `title` | yes | Browser tab title |
| `name` | yes | Short brand word, top left |
| `tagline` | yes | One line beside the brand |
| `diagramLabel` | yes | Screen reader label for the diagram |
| `key` | yes | Unique storage prefix, such as `my-course-tour` |
| `blueprint` | no | `true` if lesson 1 surveys everything. It then shows all parts as a dashed plan. |
| `filesHeading` | no | Title of the files list. Default `Files touched`. |
| `codeRoots` | no | Folders the coverage check walks, such as `["src"]`. Default the whole repo. |

## zones: the main areas
`{id, label, born, col, row}`. `col` and `row` are small integers. Zones in one column share a width and fill the height together. `born` is the first lesson with a part in the zone.

Optional: `stack:{from}` draws copies behind the zone from that lesson, for "many of these run at once". `note:{from,text}` shows a small corner note.

## nodes: the parts
`{id, label, sub, zone, born, src, chg}`

- `id`: stable and short. Never change it after the first build.
- `label`: 1 to 3 words. `sub`: under 60 characters.
- `born`: the lesson that adds it. `src`: a real path, relative to the code folder. The checker fails if it is missing.
- `chg`: `{"<lesson>": "what changed"}`. Lessons must be after `born`.

Optional: `external:true` (a part outside the code, such as a hosted service or a CLI, so `src` can be a plain name), `stack:true` (a pile of copies), `ring:{from,label}` (a wrapper drawn around the part from a lesson), `meter:{levels:{"<lesson>":0.45},ticks:[0.6,0.8],ticksFrom:4}` (a gauge).

**Groups and chips.** For many small items such as tools or routes: one node with `group:true`, then one node per item with `parent:"<group id>"`, `about:"one line"`, and no `zone`. Link to the group, not to chips.

## edges: the links
`{id, a, b, born, label}`: `a` to `b`. `born` must not come before either end exists. `label` shows as a tooltip.

## lessons
`{n, short, title, thesis, beats}` are required. `n` counts from 1.

Optional: `alt` (a second title), `date`, `url`, `stats:[["value","caption"]]` (3 items), `try` (a command), `files:["+path","~path"]` (`+` added, `~` changed).

## beats: the steps inside a lesson
`{t, body, focus, flow, code}`

- `t`: the step title. `body`: HTML, using `p`, `ul`, `li`, `code` and `strong`.
- `focus`: part ids to highlight. A part from a later lesson shows as a ghost.
- `flow`: link ids in order. A dot travels along them. Each must exist by this lesson.
- `code`: `{cap, src}`, a caption and a short sample.

## Limits
6 zones, 60 parts, and 16 parts per zone. 4 to 6 beats per lesson. Number keys reach lesson 9. Beyond that use the rail.
