#!/usr/bin/env python3
"""Extract an AI-friendly layout description of a PDF template.

The output is the input for writing a template map (`template.<lang>.map.json`).
All coordinates are PDF points with the origin at the TOP-LEFT of the page
(the same convention the map uses), rounded to 0.1pt.

Reported per page:
  * lines      - text lines with bbox (to locate questions and free space)
  * checkboxes - box glyphs (☐ □ ...) with the label printed after them, and
                 drawn squares with the text directly left/right of them (if adjacent)
  * numbers    - standalone numbers with bbox (for "circle the number" forms)
  * underlines - runs of "____" that mark handwritten answer slots
  * tables     - table cells rebuilt from ruling lines, with the text inside

Usage: python3 tools/pdf_layout.py <template.pdf> [--format json|text]
Requires PyMuPDF (`pip install pymupdf`).
"""
import argparse
import json
import re
import sys

import pymupdf

BOX_GLYPHS = set("☐□▢❏❑")


def r(v):
    return round(v, 1)


def rect(b):
    return [r(b[0]), r(b[1]), r(b[2]), r(b[3])]


def extract_text(page):
    lines, boxes, underlines = [], [], []
    raw = page.get_text("rawdict")
    for block in raw["blocks"]:
        for line in block.get("lines", []):
            chars = [c for s in line["spans"] for c in s["chars"]]
            text = "".join(c["c"] for c in chars).strip()
            if not text:
                continue
            lines.append({"text": text, "bbox": rect(line["bbox"])})
            # checkboxes: glyph + following label up to the next glyph
            for i, c in enumerate(chars):
                if c["c"] in BOX_GLYPHS:
                    label = []
                    for c2 in chars[i + 1:]:
                        if c2["c"] in BOX_GLYPHS:
                            break
                        label.append(c2["c"])
                    boxes.append({
                        "bbox": rect(c["bbox"]),
                        "label": "".join(label).strip(),
                        "line": text,
                    })
            # underscores used as answer slots
            run = []
            for c in chars + [None]:
                if c is not None and c["c"] == "_":
                    run.append(c)
                    continue
                if len(run) >= 4:
                    underlines.append({
                        "bbox": rect((run[0]["bbox"][0], run[0]["bbox"][1],
                                      run[-1]["bbox"][2], run[-1]["bbox"][3])),
                        "line": text,
                    })
                run = []
    return lines, boxes, underlines


def drawn_boxes(page, lines):
    """Small stroked squares drawn as vector graphics (Word/LibreOffice checkboxes)."""
    out = []
    candidates = []
    for d in page.get_drawings():
        # a square is either one "re" item or a closed path of lines; use the path bounds
        if all(item[0] in ("l", "re", "qu") for item in d["items"]):
            candidates.append(d["rect"])
    for b in candidates:
            if not (5 <= b.width <= 16 and 5 <= b.height <= 16 and abs(b.width - b.height) <= 3):
                continue
            label = ""
            for ln in lines:
                lb = ln["bbox"]
                same_row = lb[1] - 3 <= (b.y0 + b.y1) / 2 <= lb[3] + 3
                if same_row and 0 <= b.x0 - lb[2] <= 25:
                    label = ln["text"]
                elif same_row and 0 <= lb[0] - b.x1 <= 10 and not label:
                    label = ln["text"]
            out.append({"bbox": rect(b), "label": label, "line": label, "drawn": True})
    # Boxes with a neighbouring box on the same row form a grid: adjacent text is a row label, not an option label.
    for bx in out:
        for other in out:
            if other is bx:
                continue
            if abs(other["bbox"][1] - bx["bbox"][1]) < 3 and abs(other["bbox"][0] - bx["bbox"][0]) < 60:
                bx["label"] = bx["line"] = ""
                break
    # drawings can repeat the same square (fill + stroke)
    seen, unique = set(), []
    for bx in out:
        key = tuple(round(v) for v in bx["bbox"])
        if key not in seen:
            seen.add(key)
            unique.append(bx)
    return unique


def numbers(page):
    out = []
    for w in page.get_text("words"):
        if re.fullmatch(r"\d+", w[4]):
            out.append({"text": w[4], "bbox": rect(w[:4])})
    return out


def ruling_segments(page):
    """Thin filled rects and stroked lines become horizontal/vertical segments."""
    hs, vs = [], []
    for d in page.get_drawings():
        for item in d["items"]:
            kind = item[0]
            if kind == "re":
                b = item[1]
                if b.height <= 2 and b.width > 2:
                    hs.append(((b.y0 + b.y1) / 2, b.x0, b.x1))
                elif b.width <= 2 and b.height > 2:
                    vs.append(((b.x0 + b.x1) / 2, b.y0, b.y1))
            elif kind == "l":
                p1, p2 = item[1], item[2]
                if abs(p1.y - p2.y) < 1:
                    hs.append((p1.y, min(p1.x, p2.x), max(p1.x, p2.x)))
                elif abs(p1.x - p2.x) < 1:
                    vs.append((p1.x, min(p1.y, p2.y), max(p1.y, p2.y)))
    return hs, vs


def cluster(values, tol=1.5):
    out = []
    for v in sorted(values):
        if out and v - out[-1][-1] <= tol:
            out[-1].append(v)
        else:
            out.append([v])
    return [sum(c) / len(c) for c in out]


def extract_tables(page, lines):
    hs, vs = ruling_segments(page)
    if len(hs) < 2 or len(vs) < 2:
        return []
    ys = cluster([h[0] for h in hs])
    cells = []
    for row, (y0, y1) in enumerate(zip(ys, ys[1:])):
        mid = (y0 + y1) / 2
        xs = cluster([v[0] for v in vs if v[1] - 1 <= mid <= v[2] + 1])
        for col, (x0, x1) in enumerate(zip(xs, xs[1:])):
            inside = [ln["text"] for ln in lines
                      if ln["bbox"][0] >= x0 - 2 and ln["bbox"][2] <= x1 + 2
                      and ln["bbox"][1] >= y0 - 2 and ln["bbox"][3] <= y1 + 2]
            cells.append({"row": row, "col": col, "rect": rect((x0, y0, x1, y1)),
                          "text": " ".join(inside)})
    return [{"cells": cells}] if cells else []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf")
    ap.add_argument("--format", choices=["json", "text"], default="text")
    args = ap.parse_args()
    doc = pymupdf.open(args.pdf)
    pages = []
    for n, page in enumerate(doc):
        lines, boxes, underlines = extract_text(page)
        boxes += drawn_boxes(page, lines)
        pages.append({
            "page": n,
            "size": [r(page.rect.width), r(page.rect.height)],
            "lines": lines,
            "checkboxes": boxes,
            "underlines": underlines,
            "numbers": numbers(page),
            "tables": extract_tables(page, lines),
        })
    if args.format == "json":
        json.dump({"file": args.pdf, "pages": pages}, sys.stdout, ensure_ascii=False, indent=1)
        print()
        return
    for p in pages:
        print(f"## page {p['page']} size={p['size']}")
        for ln in p["lines"]:
            print(f"  line {ln['bbox']} {ln['text']}")
        for b in p["checkboxes"]:
            print(f"  box  {b['bbox']} label={b['label']!r}")
        for nb in p["numbers"]:
            print(f"  num  {nb['bbox']} {nb['text']}")
        for u in p["underlines"]:
            print(f"  slot {u['bbox']} in {u['line']!r}")
        for t in p["tables"]:
            for c in t["cells"]:
                print(f"  cell r{c['row']} c{c['col']} {c['rect']} {c['text']!r}")


if __name__ == "__main__":
    main()
