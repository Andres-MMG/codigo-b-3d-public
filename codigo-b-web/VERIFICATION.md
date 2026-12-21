# Verification record · 2026-12-18

## Full-cell check against the supplied screenshots

The desktop screenshot shows **2/11, 1357, BITCOIN associated with itself**.
The boxed web screenshot shows **1/11, 8429, ARB associated with BITCOIN**.
They cannot be compared as the same matrix. The composite screenshot repeats
these two views; it is not a third distinct page.

For this check we grouped equal glyphs from the supplied PNGs and read
the distinct glyph shapes by hand, before comparison. On the desktop the
grid starts at pixel (80,192) with 15 × 15 spacing. Sampling the interior
of each cell produced 33 glyph variants (27 letters including final forms,
plus six variants on highlighted backgrounds). On the web, the grid starts
at (38,469), spacing 13 × 15; the highlighted glyphs were read separately.
The composite repeats both grids at (76,196) and (1334,332).

| Direct reading | Comparison | Different cells | SHA-256 prefix |
|---|---|---:|---|
| Desktop page 2 | Web API page 2 | 0 / 1,271 | `d0551076bbd3` |
| Web screenshot page 1 | Web API page 1 | 0 / 1,271 | `e135473efa02` |
| Web API pages 1–11 | Separate indexing of the verified text | 0 / 13,981 | See test |

The [regression test](backend/tests/test_desktop_observation.py) pins both
full digests. Hash the 31 rows in top-to-bottom order, each from physical
left to right, keeping Hebrew final forms, UTF-8 without separators. On
these long-stride seven-letter windows the independent zero-based lookup is
`(position - 1 + (row - 12) * distance + column - 20) % 304858`.
No full desktop-cell evidence is claimed for the other ten pages.
Typeface, colors and pixel dimensions are not expected to be identical.

To reproduce the gray column, search **BITCOIN** in Latin, associate
**BITCOIN** in Latin, choose result **2** and check the distance **1357**.
The primary and secondary selections coincide at column 20, rows 12–18
(zero-based). A different associated term changes the markings, not the letters.

### Independent word inventory and web checks

The [offline tool](tools/WORDS.md) read the original five reader files and
the hash-checked corpus without starting either application. Of 12,909
normalized reader forms, 11,236 were at least four letters long.

| Rule | Forms found | Paths | Paths touching the seven primary cells |
|---|---:|---:|---:|
| Adjacent, all eight directions | 3,903 | 9,973 | 273 |
| Variable stride, first per form and page | 6,802 | 35,943 | 1,301 |

All 9,973 adjacent paths were checked against the grid letters, start,
direction and crossing flag. Of those paths, 5,577 are horizontal. After
discovery, the independent variable-stride CSV was checked against the
web engine's `first_association` with each original Hebrew form on each
page. Comparing the selected cells, allowing reverse reading order, gave
35,943 matches and 87,653 misses with zero differences (123,596 checks).
These are **not** 123,596 observations of the desktop application.

On page 2, a sixteen-letter horizontal context in each of rows 13 and 14
matches the local Genesis reader at 42:34 and 43:18 respectively.
The word for spies (13:16–21) is part of a negated phrase. The word for
money (14:8–11) and the phrase about the sacks (14:15–23) are from the
same line of ordinary narrative. Only the first and third paths touch
column 20. This is why matches without context can be misleading.

The production browser check saved BITCOIN, ARB, TORAH, BITCOIN as a
self-association, and the Hebrew word for money with **Localizar** on
page 2. After reload, opening all five restored the selected pages and
highlights without any new `els`, `associations` or `secondary` POSTs in
the local server log. Matrix and verse reads still occurred. The restored
self-association retained the full original 1,271-character grid.

## Observed in the Windows application

The original process ran the Latin **BITCOIN** search, standard transformation,
advanced level (10,000). It reached the result screen after about 50 minutes
on its own status clock, not a controlled CPU benchmark. Its primary text
export confirms the parameters and 11 results; it does **not** contain cell
coordinates. We visited each result in both applications. The last desktop
record disabled **Siguiente**. We then submitted **ARB** as the associated
Latin term. The desktop showed eleven matrices with one three-letter
highlight apiece. The table records what was displayed, not generated model
predictions. Coordinates are zero-based, counted from the top left.

| No. | Primary distance | ARB cells in display order |
|---:|---:|---|
| 1 | 8429 | 0:30 → 1:16 → 2:2 |
| 2 | 1357 | 1:3 → 6:15 → 11:27 |
| 3 | 4717 | 0:11 → 4:23 → 8:35 |
| 4 | 4878 | 0:17 → 2:27 → 4:37 |
| 5 | 7353 | 2:16 → 2:17 → 2:18 |
| 6 | 134 | 0:0 → 2:8 → 4:16 |
| 7 | 8570 | 2:9 → 8:7 → 14:5 |
| 8 | 4666 | 3:12 → 3:18 → 3:24 |
| 9 | 2562 | 0:2 → 6:4 → 12:6 |
| 10 | 1798 | 0:8 → 3:9 → 6:10 |
| 11 | 2648 | 4:30 → 5:18 → 6:6 |

[Desktop regression](backend/tests/test_desktop_observation.py) sends both
requests through the public HTTP interface using a test client. It checks
the observed Latin-to-Hebrew display units, completion, count, ordered
distances and all 33 associated coordinates. It neither runs the executable
nor imports local reference JSON. Use the [steps](README.md#reproduce-a-search)
to compare manually. The desktop's **Guardar** action writes to a fixed drive
path without a file chooser; it is not necessary for comparison.

### Additional orientation controls

With **TORAH** associated to the same primary results, the desktop produced
two windows. Matching their letters to the original primary windows identified
records 6 and 8. The second requires the reversed term. Native secondary
distance captions were 8429 and 1357, apparently indexed by filtered ordinal;
the web keeps the actual primary distances (134 and 4666) and positions.
The observed paths were:

- 19:3 → 19:5 → 19:7 → 19:9 → 19:11
- 10:1 → 14:8 → 18:15 → 22:22 → 26:29

Associating **BITCOIN** to itself returned all eleven records, with gray
overlap observed on both of the first two opposite orientations. The test
additionally checks the expected seven crossings in each returned window.

### Why the secondary search changed

Adjacent lines on the first window produced 23:29 → 23:30 → 23:31, unlike
the green desktop cells above. The ordinary matcher instead traverses the
flattened 31 × 41 matrix in order. For each first letter it tries later second
letters as positive strides. Only the first character-consistent candidate at
each start is checked for column progression. A rejected candidate advances
to the **next start**. If the path spans rows, the one-based remainders of
its second and third positions determine the monotonic column check. The
first accepted path wins. On a miss, retry the reversed term. This reconstruction
from the local static analysis was cross-checked against the table and controls
above. It does not establish the behavior of all fallback paths, multi-term or thematic expansion, or the statistical
formula. The web client groups at most 32 windows per request, preserving
duplicates and original order. Cancelling discards partial results.

## Separate evidence: installed corpus and static references

- Original EXE SHA-256: `9f6c687e0fd4d4ad08586ed5446611207cad2dbcb8757053935752bceec317be`.
  Corpus digest and lock policy: [verified reader](backend/CORPUS.md).
  With the executable holding the file exclusively, a fresh API process
  reported the validated packed source and returned HTTP 200 instead of 503.
  Missing files, invalid bytes and ordinary access denial are not lock events.
- The [static fixture test](backend/tests/test_primary_reference.py) compares
  records, signed witnesses and ordering against the local reconstruction,
  **not** the executable. Separate HTTP checks covered all eleven BITCOIN
  matrix payloads. The desktop was visually sampled, not pixel-diffed.
- Machine-specific HTTP observations with the packed source: BITCOIN
  1.92 s / 1.25 s (11 complete), Hebrew `יהוההוא` 1.65 s (405 complete,
  previously 389 partial). Three overlapping primary requests returned
  200/200/429. An intentionally dense query stopped at the 10,000-record
  native cap. See [engine design and tradeoffs](backend/ENGINE.md).
- Reader: 4,927 unambiguous complete verses cover 257,548 positions out of
  304,858. The remaining positions are not assigned by approximation.
  [Mapping criteria](backend/VERSE_CONTEXT.md).

## Repeatable checks

Use [the test commands](README.md#test). The local Python 3.11.7 environment
used FastAPI 0.133.1, Pydantic 2.13.4, Uvicorn 0.41.0 and httpx 0.28.1.
The frontend used Node 22.23.3. This was **not** a fresh installation of the
pinned requirements. The full suite needs local resources and static reference
files. No corpus, original UI images or user exports are part of the source.

Local checks: 77 Python tests, 12 Node tests, lint and the production build.
Browser checks included cancel and retry, edited inputs, invalid ranges,
direct navigation, all 33 associated cells, Genesis 1:1, the adjacent mode,
the lexicon, font and help. The build warns about browser metadata age and
the runtime font URL; the local viewer reported the font loaded.

The web UI does not reproduce legacy probability scores. The displayed counts
describe only the actual returned records. Export serialization is tested;
an OS download, physical printout and alternative browser engines were not
verified.
