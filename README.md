# lesson-visualizer

A Claude Code skill that turns a course into an interactive guided tour. You give it the lesson files (PDF or Markdown) and the finished code. It builds one self-contained HTML page: an architecture diagram that grows lesson by lesson, with a step-by-step tour panel beside it.

Each lesson shows as a diff on the diagram. Parts added in that lesson are green, parts changed are amber, and parts that arrive later can show as faint outlines.

## What the page has

- A lesson rail across the top, one button per lesson.
- A zoomable, pannable diagram of the whole code base, grouped into zones.
- A tour panel per lesson: summary, key numbers, a diff list of added and changed parts, short steps with code snippets, files touched, and a "try it" command.
- 3 views: build-up, diff only, and with ghosts (later parts as outlines).
- Light and dark themes, keyboard steps (arrow keys, 1 to 9), and a phone layout.

## Example Video of lesson-visualizer applied to a third party lesson repo
https://github.com/user-attachments/assets/e64c3d90-7e7b-497f-b084-21fa06baa9ba



## Requirements

- [Claude Code](https://claude.com/claude-code)
- [uv](https://docs.astral.sh/uv/) (it fetches PyMuPDF for reading PDFs on demand)
- Python 3.10 or later
- Node.js 18 or later

## Install

Clone the repo into your Claude Code skills folder:

```bash
git clone https://github.com/PyGuy2000/lesson-visualizer.git ~/.claude/skills/lesson-visualizer
```

Restart Claude Code so it picks up the skill.

## Use

Open Claude Code in the course repo and ask for a tour:

```
build a lesson tour for this course
```

Claude asks for 2 paths: the folder with the lesson files and the folder with the finished code. It reads each lesson, maps the code, matches the two, and writes a preview. It stops there so you can check `docs/lesson_tour/review.md` and `docs/lesson_tour/preview.html` before it builds the final page.

When a lesson or the code changes later, ask:

```
update the lesson tour
```

It redoes only the lessons and code that changed and keeps every existing part id.

## How it decides what goes where

- The code is the end point. The diagram after the last lesson must match the finished code.
- The lessons give the order. They say which lesson adds or changes each part.
- A part no lesson mentions goes to the first lesson that needs it, and the review sheet lists it as a guess.
- A lesson claim with no matching code stays off the diagram, and the review sheet lists it.

## Output files

All output goes to `<project>/docs/lesson_tour/` by default:

| File | Purpose |
|---|---|
| `tour.json` | All course content. Positions are computed at build time. |
| `review.md` | The review sheet for you to approve. |
| `preview.html` | The page built for review. |
| `record.json` | Fingerprints of the approved lessons and code, used to find changes. |
| `../lesson_tour.html` | The final page. |

The page is a single HTML file. It loads fonts from Google Fonts and nothing else, so you can email it, host it anywhere, or open it offline.

## Layout

```
SKILL.md                 instructions Claude follows
assets/template.html     the page template, shared by every course
references/              data format, match format, agent briefs
scripts/lessons.py       reads lessons, scans code, tracks changes
scripts/merge.py         joins lesson notes and the code map into tour.json
scripts/check.mjs        checks tour.json against the code
scripts/layout.mjs       places zones and parts
scripts/route.mjs        routes the links between parts
scripts/build.mjs        writes the HTML page
scripts/vendor/          ELK layout library
```

## License

MIT, see [LICENSE](LICENSE).

`scripts/vendor/elk.bundled.js` is [Eclipse Layout Kernel (ELK)](https://eclipse.dev/elk/) via [elkjs](https://github.com/kieler/elkjs), under the Eclipse Public License 2.0. Its license is in `scripts/vendor/ELK-LICENSE.md`.
