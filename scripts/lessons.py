#!/usr/bin/env python3
"""Lesson and code bookkeeping for lesson-visualizer.

Run through uv so the PDF library is available:
  uv run --no-project --with pymupdf python -I lessons.py <command> ...

  extract <lessons_dir> <work_dir>     text + figure pages for each lesson, in order
  scan    <code_dir>                   structure summary of the finished code
  status  <lessons_dir> <code_dir> <tour_dir>   what changed since the last approved build
  record  <lessons_dir> <code_dir> <tour_dir>   save the current state as approved
"""
import collections, hashlib, json, pathlib, re, subprocess, sys

LESSON_TYPES = {".pdf", ".md", ".markdown"}
SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "__pycache__", "dist", "build", ".mypy_cache",
             ".ruff_cache", ".pytest_cache", ".next", "target", ".idea", ".vscode", ".playwright-mcp"}
CODE_TYPES = {".py", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".go", ".rs", ".java", ".kt", ".rb", ".cs", ".cpp", ".c", ".h",
              ".swift", ".php", ".sh", ".sql", ".yaml", ".yml", ".toml", ".tf", ".ipynb"}
MANIFESTS = ("pyproject.toml", "package.json", "go.mod", "Cargo.toml", "pom.xml", "Makefile", "docker-compose.yml", "Dockerfile")


def lesson_files(lessons_dir):
    files = [p for p in pathlib.Path(lessons_dir).iterdir() if p.suffix.lower() in LESSON_TYPES]
    def number(p):
        m = re.search(r"(?:lesson|lecture|part|chapter|module|step)[\s_-]*(\d+)", p.stem, re.I) or re.match(r"\s*(\d+)", p.stem)
        return int(m.group(1)) if m else None
    numbered = [(number(p), p) for p in files]
    missing = [p.name for n, p in numbered if n is None]
    counts = collections.Counter(n for n, _ in numbered if n is not None)
    dupes = sorted(n for n, c in counts.items() if c > 1)
    ordered = [p for _, p in sorted(numbered, key=lambda x: (x[0] is None, x[0] or 0, x[1].name))]
    return ordered, missing, dupes


def sha(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()


def split_markdown(text):
    parts = re.split(r"(?m)^(?=#{1,2} )", text)
    return [{"heading": s.splitlines()[0].lstrip("# ").strip(), "text": s} for s in parts if s.strip().startswith("#")]


def read_pdf(path, out_dir):
    import pymupdf
    doc = pymupdf.open(path)
    sizes = collections.Counter()
    lines = []
    figures = []
    for i, page in enumerate(doc, 1):
        for block in page.get_text("dict")["blocks"]:
            for line in block.get("lines", []):
                text = "".join(s["text"] for s in line["spans"]).strip()
                if not text:
                    continue
                size = max(s["size"] for s in line["spans"])
                sizes[round(size, 1)] += len(text)
                lines.append((i, size, text))
        big = [im for im in page.get_image_info() if im["width"] >= 300 and im["height"] >= 150]
        if big:
            name = out_dir / f"page-{i:03d}.png"
            page.get_pixmap(dpi=90).save(name)
            figures.append(name.name)
    body = sizes.most_common(1)[0][0] if sizes else 0
    sections, text_out = [], []
    last_heading = None
    for page, size, text in lines:
        heading = size >= body * 1.2 and len(text) < 100
        if heading and last_heading == round(size, 1) and sections:   # a heading wrapped onto a second line
            sections[-1]["heading"] += " " + text
            sections[-1]["text"] += text + "\n"
            text_out[-1] = f"\n## {sections[-1]['heading']}\n"
            continue
        last_heading = round(size, 1) if heading else None
        text_out.append(f"\n## {text}\n" if heading else text)
        if heading:
            sections.append({"heading": text, "text": ""})
        if sections:
            sections[-1]["text"] += text + "\n"
    return "\n".join(text_out), sections, figures, len(doc)


def extract(lessons_dir, work_dir):
    files, missing, dupes = lesson_files(lessons_dir)
    work = pathlib.Path(work_dir)
    work.mkdir(parents=True, exist_ok=True)
    lessons = []
    for n, path in enumerate(files, 1):
        out = work / f"L{n}"
        out.mkdir(exist_ok=True)
        if path.suffix.lower() == ".pdf":
            text, sections, figures, pages = read_pdf(path, out)
        else:
            text = path.read_text(encoding="utf-8", errors="replace")
            sections, figures, pages = split_markdown(text), [], 0
        (out / "text.md").write_text(text, encoding="utf-8")
        lessons.append({"n": n, "file": path.name, "sha256": sha(path), "pages": pages, "chars": len(text),
                        "text": str(out / "text.md"), "figures": figures, "headings": [s["heading"] for s in sections]})
    # one file = no build-up by file, so its headings become the lessons
    if len(files) == 1 and lessons[0]["headings"]:
        src = files[0]
        secs = read_pdf(src, work / "L1")[1] if src.suffix.lower() == ".pdf" else split_markdown(src.read_text(encoding="utf-8", errors="replace"))
        merged = []
        for s in secs:   # a very short section is a label, not a lesson
            if merged and len(merged[-1]["text"]) < 1500:
                merged[-1]["text"] += s["text"]
            else:
                merged.append(dict(s))
        secs = merged if src.suffix.lower() == ".pdf" else [s for s in secs if len(s["text"]) > 200]
        if len(secs) >= 2:
            figures = lessons[0]["figures"]
            lessons = []
            for n, s in enumerate(secs, 1):
                out = work / f"S{n}"
                out.mkdir(exist_ok=True)
                (out / "text.md").write_text(s["text"], encoding="utf-8")
                lessons.append({"n": n, "file": src.name, "section": s["heading"], "sha256": sha(src), "chars": len(s["text"]),
                                "text": str(out / "text.md"), "figures": [], "headings": [s["heading"]]})
            lessons[0]["figuresDir"] = str(work / "L1")
            lessons[0]["figures"] = figures
    result = {"split": any("section" in l for l in lessons), "needOrder": missing, "duplicateNumbers": dupes, "lessons": lessons}
    (work / "lessons.json").write_text(json.dumps(result, indent=1), encoding="utf-8")
    print(json.dumps({**result, "lessons": [{k: l[k] for k in ("n", "file", "chars") if k in l} | {"figures": len(l["figures"]), "section": l.get("section")} for l in lessons]}, indent=1))


def git(code_dir, *args):
    r = subprocess.run(["git", "-C", str(code_dir), *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else None


def walk(code_dir):
    root = pathlib.Path(code_dir)
    for p in root.rglob("*"):
        if p.is_file() and not any(part in SKIP_DIRS for part in p.relative_to(root).parts):
            yield p


def fingerprint(code_dir):
    h = hashlib.sha256()
    for p in sorted(walk(code_dir)):
        if p.suffix in CODE_TYPES:
            h.update(f"{p}:{p.stat().st_size}:{p.stat().st_mtime_ns}".encode())
    return h.hexdigest()


def scan(code_dir):
    root = pathlib.Path(code_dir)
    per_dir, types = collections.Counter(), collections.Counter()
    for p in walk(root):
        if p.suffix in CODE_TYPES:
            rel = p.relative_to(root)
            types[p.suffix] += 1
            for depth in range(1, min(len(rel.parts), 4)):
                per_dir["/".join(rel.parts[:depth])] += 1
    print(json.dumps({"root": str(root), "head": git(root, "rev-parse", "HEAD"), "types": types.most_common(8),
                      "manifests": sorted(str(p.relative_to(root)) for p in walk(root) if p.name in MANIFESTS),
                      "dirs": dict(sorted(per_dir.items()))}, indent=1))


def current(lessons_dir, code_dir):
    files, _, _ = lesson_files(lessons_dir)
    return {"lessons": {p.name: sha(p) for p in files}, "code": {"head": git(code_dir, "rev-parse", "HEAD"), "fingerprint": fingerprint(code_dir)}}


def status(lessons_dir, code_dir, tour_dir):
    path = pathlib.Path(tour_dir) / "record.json"
    now = current(lessons_dir, code_dir)
    if not path.exists():
        print(json.dumps({"mode": "first-run", "lessons": list(now["lessons"])}, indent=1))
        return
    old = json.loads(path.read_text())
    before, after = old["lessons"], now["lessons"]
    report = {"mode": "update", "new": [f for f in after if f not in before], "removed": [f for f in before if f not in after],
              "changed": [f for f in after if f in before and after[f] != before[f]],
              "codeChanged": now["code"]["fingerprint"] != old["code"]["fingerprint"], "files": [], "partsTouched": []}
    if old["code"]["head"] and now["code"]["head"]:
        names = git(code_dir, "diff", "--name-only", old["code"]["head"]) or ""
        report["files"] = names.splitlines()
    tour = pathlib.Path(tour_dir) / "tour.json"
    if tour.exists() and report["files"]:
        parts = json.loads(tour.read_text())["nodes"]
        report["partsTouched"] = sorted({n["id"] for n in parts if n.get("src") and any(f.startswith(n["src"].rstrip("/")) for f in report["files"])})
    report["upToDate"] = not (report["new"] or report["removed"] or report["changed"] or report["codeChanged"])
    print(json.dumps(report, indent=1))


def record(lessons_dir, code_dir, tour_dir):
    path = pathlib.Path(tour_dir) / "record.json"
    path.write_text(json.dumps(current(lessons_dir, code_dir), indent=1) + "\n")
    print(f"saved {path}")


if __name__ == "__main__":
    commands = {"extract": extract, "scan": scan, "status": status, "record": record}
    if len(sys.argv) < 3 or sys.argv[1] not in commands:
        sys.exit(__doc__)
    commands[sys.argv[1]](*sys.argv[2:])
