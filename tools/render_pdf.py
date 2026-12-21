#!/usr/bin/env python3
"""Render PDF pages to PNG for visual checks: render_pdf.py <file.pdf> [--dpi 80] [--page N]"""
import argparse
from pathlib import Path

import pymupdf

ap = argparse.ArgumentParser()
ap.add_argument("pdf")
ap.add_argument("--dpi", type=int, default=80)
ap.add_argument("--page", type=int)
a = ap.parse_args()
doc = pymupdf.open(a.pdf)
for i, page in enumerate(doc):
    if a.page is not None and i != a.page:
        continue
    out = Path(a.pdf).with_suffix(f".p{i}.png")
    page.get_pixmap(dpi=a.dpi).save(out)
    print(out)
