# Building the knowledge database

This is a maintainer workflow. End users receive `data/mingli.db` and do not build or manage the
corpus.

## Inputs and output

- Private input PDFs: `books/` (gitignored)
- Generated manifest: `books/manifest.json` (gitignored)
- Shipped runtime artifact: `data/mingli.db`

```bash
bun install
make build-db
make check
```

The builder hashes every PDF, removes exact duplicates, extracts each page separately with
Ghostscript, cleans common PDF artifacts, chunks the original Chinese text, and builds a Simplified
character-tokenized FTS5 search copy. The model receives the original Chinese text; the normalized
copy is search-only.

## Current corpus status

- 19 PDF files
- 17 unique PDFs after removing two exact duplicate pairs
- 13 unique PDFs have usable embedded text and are included
- 4 scan-only PDFs are currently skipped: `- (1).pdf`, `- (4).pdf`, `- (6).pdf`, `1.pdf`
- Current database: 2,978 chunks, approximately 16.4 MB

`scripts/build/ocr.swift` is an OCR pilot. Apple Vision performs well on horizontal Chinese pages,
but the tested vertical layouts require column detection and a stronger vertical OCR pass. The
builder deliberately skips those books rather than inserting unreliable text.

## Requirements

- Bun
- Ghostscript (`brew install ghostscript`)
- macOS `mdls` for PDF page counts

## Copyright

A SQLite database containing extracted full text is still a distribution of those books. Do not
publish or commit `data/mingli.db` unless every included source is public-domain, licensed for
redistribution, or you otherwise have the necessary rights. The current private input set contains
modern 紫微斗数 books and lecture materials whose redistribution status must be checked.
