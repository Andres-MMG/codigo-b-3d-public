# Search notebook: reproducible examples

The 21 shortcuts in `src/lib/searchExamples.ts` are inputs, not stored search results.
Each reruns a standard search in both directions from skip 1 through the stated maximum.
The selected 2D sheet is the first with a crossing, otherwise the first with a match.
The 3D stack shares the same checked references. The original five exact-skip cases, COVID19
and the free-text shortcuts retain their initial ranges.

The exploratory run covered 28 primary forms (18 Latin, 10 Hebrew), 107 candidate pairs
and 808 primary hits, counting each primary once. Of these pairs, 13 had no primary sheet,
31 had no associated match on an available sheet, 43 occurred without crossing and 20 shared
a cell. Counts refer to pairs, not unique concepts. The full run used the local verified
Pentateuch, including the two long Hebrew runs not offered as shortcuts.

To reproduce: call `search_els` with the normalized standard pattern, both directions and
a limit of 10,000 results. For each hit build the normal 31 × 41 matrix at its canonical
start and skip. For the secondary use the first variable-stride association plus all
adjacent lines in eight directions, de-duplicating reversals. A crossing is a shared
matrix cell, not merely the same character or the same source passage. A missing result
does not rule out other patterns, spellings, ranges or paths.

**Control.** Reorder MARTE in all 120 ways, transcribe each, deduplicate by the standard
search pattern, and run each against the same 30 ALIEN sheets (skips 1–25).
All 60 distinct patterns appeared; 22 crossed. MARTE and MARTA map to the same pattern.
This is a descriptive sensitivity check, not a significance test. Results were selected
after inspection, with different search ranges and overlapping windows. See the
[statistical critique of Bible codes](https://users.cecs.anu.edu.au/~bdm/codes/StatSci/StatSci.pdf).

**Reading guide.** The [Exodus narrative](https://www.sefaria.org/Exodus.14) and
[war laws](https://www.sefaria.org/Deuteronomy.20.1-8) provide historical vocabulary.
[Jacob's gate](https://www.sefaria.org/Genesis.28.17) is a literary image.
Neither [astronomical vocabulary](https://science.nasa.gov/universe/galaxies/) nor
[time travel](https://plato.stanford.edu/entries/time-travel/) is a translation of
the ancient text. No entry establishes a prediction or a hidden physical phenomenon.
