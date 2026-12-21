#!/usr/bin/env python3
"""Draft a template map by assigning checkbox glyphs to choice options.

Walks the choice fields of form.json in document order and consumes the
checkbox glyphs of the PDF (sorted by page, then top-to-bottom, left-to-right)
one option at a time. Box labels are compared with option labels/values of the
template language; a mismatch stops with an error so nothing is silently
shifted.

Only covers checkbox-glyph choices. Text fields, table cells, scores and
choices marked in table cells must be added by hand (or by an AI) using the
output of tools/pdf_layout.py. Existing entries of --merge are kept.

Usage:
  python3 tools/automap.py forms/<id>/form.json forms/<id>/template.de.pdf \
      [--lang de] [--merge forms/<id>/template.de.map.json] [--skip path1,path2]
"""
import argparse
import json
import re
import sys
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).parent))
from pdf_layout import drawn_boxes, extract_text  # noqa: E402


def text(v, lang):
    if isinstance(v, str):
        return v
    return v.get(lang) or next(iter(v.values()))


def norm(s):
    # dot leaders ("ja......") and colons are layout, not label
    return re.sub(r"[\s.:\u2026]", "", s).lower()


def choice_fields(form):
    out = []

    def walk(items, prefix):
        for it in items:
            path = prefix + it["id"]
            if it["type"] == "choice":
                opts = it["options"]
                if isinstance(opts, str):
                    opts = form["optionSets"][opts]
                out.append((path, opts))
            elif it["type"] == "group":
                walk(it["items"], path + ".")

    walk(form["items"], "")
    return out


def dumps(obj):
    """JSON with number arrays (rects) kept on one line."""
    s = json.dumps(obj, ensure_ascii=False, indent=2)
    s = re.sub(r"\[\s*([-\d.,\s]+?)\s*\]",
                  lambda m: "[" + ", ".join(x.strip() for x in m.group(1).split(",")) + "]", s)
    return re.sub(r'\{\s*"page": (\d+),\s*"rect": (\[[^\]]*\])\s*\}', r'{"page": \1, "rect": \2}', s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("form")
    ap.add_argument("pdf")
    ap.add_argument("--lang", default="de")
    ap.add_argument("--merge")
    ap.add_argument("--skip", default="", help="comma separated choice paths that are not checkbox glyphs")
    args = ap.parse_args()

    form = json.load(open(args.form))
    doc = pymupdf.open(args.pdf)
    boxes = []
    for n, page in enumerate(doc):
        lines, page_boxes, _ = extract_text(page)
        for b in page_boxes + drawn_boxes(page, lines):
            boxes.append((n, b))
    # Sort in reading order; boxes on one text line share (almost) the same y.
    boxes.sort(key=lambda nb: (nb[0], round(nb[1]["bbox"][1] / 4), nb[1]["bbox"][0]))

    result = {"pages": doc.page_count, "fields": {}}
    if args.merge and Path(args.merge).exists():
        result = json.load(open(args.merge))
    skip = {s for s in args.skip.split(",") if s}

    i = 0
    for path, options in choice_fields(form):
        if path in skip:
            continue
        targets = {}
        for opt in options:
            if i >= len(boxes):
                sys.exit(f"ran out of checkboxes at {path}={opt['value']}")
            page, box = boxes[i]
            want = {norm(text(opt["label"], args.lang)), norm(opt["value"])}
            # Drawn squares in grids have no adjacent label; they are assigned by position only.
            if box["label"] and norm(box["label"]) not in want:
                sys.exit(f"label mismatch at {path}={opt['value']}: box #{i} on page {page} "
                         f"has label {box['label']!r} (line {box['line']!r}); expected one of {sorted(want)}")
            targets[opt["value"]] = {"page": page, "rect": box["bbox"]}
            i += 1
        result["fields"][path] = {"kind": "choice", "options": targets}
    if i != len(boxes):
        print(f"warning: {len(boxes) - i} checkboxes left unassigned", file=sys.stderr)
    result = {"$schema": "../../schema/template-map.schema.json", **result}
    print(dumps(result))


if __name__ == "__main__":
    main()
