# Public Library Editions

The comparison library is a set of normalized, public-source editions. It does not modify or replace the project's original `PENTA.H` text.

## Generated editions

| ID | Text included | Source |
| --- | --- | --- |
| `torah-wlc` | Genesis, Exodus, Leviticus, Numbers, Deuteronomy | OSHB/WLC |
| `isaiah`, `joshua`, `judges`, `psalms`, `proverbs` | The named Hebrew book | OSHB/WLC |
| `gita` | The Song Celestial chapter/verse body | Project Gutenberg #2388 |
| `dhammapada` | Dhammapada verse body | Project Gutenberg #2017 |
| `moby-dick` | Moby-Dick, chapter 1 through epilogue | Project Gutenberg #2701 |

## Rebuild and verify

Only anonymous HTTPS GETs are used. Download source files into an OS temporary directory, then build the static files:

```powershell
python -B codigo-b-web/tools/prepare_library.py --download
python -B -m unittest discover -s codigo-b-web/tools -p test_prepare_library.py
```

`catalog.json` is a compact JSON array. Every entry records the source URL, lowercase SHA-256 of the raw UTF-8 bytes in its corresponding `.txt` file, and normalized letter length.

## Normalization and attribution

Hebrew data comes from the Open Scriptures Hebrew Bible's WLC XML files. The extractor walks verse words, retains the written **ketiv** (including word-child XML text and tails), ignores the `qere` readings held in variant notes, removes marks and punctuation, and folds final forms (`ךםןףץ`) to their base forms (`כמנפצ`). Attribution: “Original work of the Open Scriptures Hebrew Bible available at https://github.com/openscriptures/morphhb”. Its annotation data is CC BY 4.0 and the WLC text is public domain.

The English editions are normalized to uppercase ASCII `A-Z` with diacritic folding. Gutenberg headers/trailers, tables of contents, chapter and epilogue headings, Gita footnote markers, Gita footnotes, and Gita `HERE ENDETH...` colophons are excluded. The retained Moby-Dick span starts with the second `CHAPTER 1. Loomings.` occurrence (the first is the contents listing) and ends at the Project Gutenberg end marker, so it includes the epilogue's prose.

The Gita body begins at `CHAPTER I`, removes inline `[FN#N]` markers, and stops at the first line-start `[FN#1]` footnote; the Dhammapada body begins at `Chapter I. The Twin-Verses` and ends at the Gutenberg trailer. These extraction boundaries intentionally retain translated verse prose only, not title matter, indices, colophons, or notes. Catalog hashes are SHA-256 over each committed normalized UTF-8 text file; the pinned tests verify both these hashes and normalized letter counts.
