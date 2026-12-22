# Código B Web

Search the verified local Pentateuch using equidistant letter sequences (ELS).
The web application reads local files, not the desktop process. It does not
require the original EXE to be running. No remote service or database is used.

## COVID19 reference set

The shortcut and a manual COVID19 search check the same 25 secondary terms.
The reference report in the word list groups them by topic and shows the
matching sheets, not just the currently checked paths. A missing or failed
sheet is not evidence that a term is absent. The video reference is CRIMEN;
the other terms are comparison queries, not claims about the video. The
Hebrew year 5780 is searched as תשפ, without the millennium or punctuation.

`POST /api/v1/search/associations/sheet` accepts one matrix `window` and
1–25 `terms` (each a study term with pattern and language). Results follow
input order: the first desktop association plus distinct adjacent paths,
or null for an unavailable matrix. This uses the same corpus and engine as
individual searches; it does not call an AI provider. The standard example
checks two sheets in two requests. Its matches are not evidence of causation.

## Optional local suggestions

“Sugerir con IA” loads [Gemma 3 270M](https://huggingface.co/onnx-community/gemma-3-270m-it-ONNX) only on request, under the [Gemma terms](https://ai.google.dev/gemma/terms).
The browser may cache the 323 MB Q4 weights and runtime. Loading is limited to four minutes and inference to two minutes.
Gemma scores a finite Spanish vocabulary using whole-token aliases in a single prediction step. Up to 20 distinct labels are shown; they are not proof of a match.
With a primary search open, “Generar y comprobar en todas las hojas” compares those terms locally against every returned sheet. It reuses native rows from the current 2D/3D session and requests only matrix coordinates for missing sheets, never the topic or candidate words. Unavailable sheets are reported separately.
Check individual suggestions or “Marcar encontradas” to highlight matching paths in both views. Selections are temporary; a new primary search resets the panel. Closing or cancelling stops unfinished work. There is no remote inference or automatic retry.

## Public resources

The release image sets `CODIGO_B_RESOURCE_MODE=web`. It serves six web help topics
and a Spanish–Hebrew index built from the same editorial glosses used by the
matrix. Empty initials have an explicit empty state. The existing
`/api/v1/resources/font/wehad` URL serves DejaVu Sans for Unicode text in this
edition. The build copies the typeface and its license from Debian, not from
the desktop installation. The license is available at `/dejavu-license.txt`.

Without that setting, local installations still require verified RTF files and
the matching original typeface. Never apply a Unicode font to legacy glyph codes.

## Explorar · matrix and word key

The selected sheet is the main 2D view. **Palabras de esta hoja** lists the
primary term and one checkbox per secondary path. Multiple paths for the same
word use one color. Hover or focus a row to trace it; a shared cell shows the
colors of its words. Coordinates are zero-based row:column.

Click dictionary findings to add them without losing earlier selections.
The dictionary filter does not filter the word key. Switch sheets to see the
corresponding marks, or use **Ampliar letras** on a small screen. A new primary
query clears the selection. Opening a saved term restores that term, not a
snapshot of every checkbox.

## Vista 3D · original sheets

Open a search (or a history entry) in **Explorar**, then **Vista 3D**. The quick
search there also uses the standard 2D search and local journal. The stack preserves
the order and all 31 × 41 cells of each result, up to 64 sheets. For centered odd
vertical paths the complete row order is inverted where necessary, without
reversing columns. The original matrices and the 2D journal are never flipped.
For BITCOIN this registers sheets 1, 5, 7 and 8 to match the other seven.
Selecting a sheet filters the list without dismantling the stack. Use **Vista
en plano** for a front-on detail, or expand the perspective controls for zoom,
opacity and spacing. Click discoveries to mark several paths together. Each
checkmark tracks one occurrence, even when the same word appears elsewhere.
Changing sheets, filters or **En hoja** / **Entre hojas** keeps the marks for
the current search. An enlarged sheet shows only the marked cells on that
plane; **Todas** shows the full paths. The trace below shows the original 2D
coordinates of the last visible mark. Click a marked row or its × to remove
it, or **Quitar todas** to remove all marks without clearing the search.

With **En hoja**, use the single search field to filter and preview paths. Press
Enter or **Añadir** to check all matches of a new term without replacing earlier
ones. Choose **Todas** to look across the stack. **Destacadas** lists checked
examples and user searches separately from the dictionary, even when **Cruzan**
is active. The two views share a checkbox per path until the primary search changes.
Explicit searches still use the local association history. Previewing does not.
For BITCOIN, EEUU, COIN and MARKET are checked where found, including sheet 1
(skip 8,429). This does not mean they cross BITCOIN.

In **Vista 3D**, choose **Ver fechas** beside the sheet controls to see
matching paths without entering a date. The list scans the selected sheet or
all loaded sheets locally (1900–2100, daytime, contiguous letters). It separates
complete dates from Hebrew years of at least three letters. Filter by civil or
Hebrew year and select a row to toggle its highlight. A civil span such as
2019–2020 describes one Hebrew year, not two matches or a specific event.

**Buscar día o intervalo** (also **Fechas** beside **Añadir**) scans a
Gregorian day or a range of up to 366 days.
The full-date scan is local: contiguous Hebrew day numerals, month name and
year numerals without spaces, punctuation or thousands, in eight directions.
It also searches for each year separately (including the first variable-stride
association). A year alone is not a date. This convention is not a verified
date encoding of the original executable. After sunset advances the Hebrew day.

Dictionary paths start at four letters. **Cruzan** requires a shared cell on the
same sheet. **Entre hojas** uses adjacent sheet numbers, rows and columns in this
ordered stack; it is not evidence of a constant stride in the original corpus.
Counts are paths, not distinct words. Aligned requests up to 11 sheets include
up to 12,000 examples per scope and crossing group (512 otherwise). With BITCOIN
the list includes all 9,973 in-plane paths and all 9,522 intersheet paths;
273 and 198 respectively intersect the primary. Clear **Cruzan** to see the rest.
**Volumen experimental** is a separate, opt-in corpus geometry.
See [the engine](backend/docs/result-stack.md) and [camera](frontend/docs/volume-camera.md).

## Start the compiled application

Use Python 3.11+, Node 22.12+ and a local copy of the required data. From the
`codigo-b-web` directory in PowerShell, provision the dependencies once:

```powershell
python -m pip install -r backend/requirements.txt
Set-Location frontend
npm.cmd ci
npm.cmd run build
Set-Location ../backend
python -B -m uvicorn app.main:app --host 127.0.0.1 --port 5173
```

Open [Código B](http://127.0.0.1:5173/) and use Ctrl+C in the server terminal
to stop it. On subsequent launches only the last command from `backend` is
needed. Build before starting the server; a missing build leaves only the API.
Do not start a second server on the same port.

For development instead, use `./start-dev.ps1` and `./stop-dev.ps1` from
`codigo-b-web`. These manage the Vite proxy on 5173 and FastAPI on 8000,
not the direct single-process launch above. Restart the backend after edits.
The script reuses installed dependencies; override with `-PythonExecutable`
and `-NodeExecutable` as needed.

## Local files required beside this directory

- `install/DATOS/BIBLIA/PENTA.H` — canonical 304,858-letter search text.
  During exclusive desktop access the [verified packed backup](backend/CORPUS.md)
  must be present at `Instalación/Penta._`. Neither file is extracted to disk.
- `install/DATOS/INFO/L1H.TXT` through `L5H.TXT` — optional reader references.
  The reader is **not** a substitute corpus; only [verified full-verse
  matches](backend/VERSE_CONTEXT.md) receive a label.
- Original RTF files from the [manifest](backend/app/services/resource_manifest.json)
  and `Instalación/Wehad.ttf` for the local lexicon and help viewer.

A source checkout does not contain these resources. Do not publish them,
private search exports, debug logs or forensic dumps with the source.

## Reproduce a search

1. Select **Latino**, **Estándar**, **Ambas**, skips 1–10000, enter
   `BITCOIN`, then **Buscar**. Expect 11 records with first distance 8429.
2. Jump to result 6 (distance 134) or 11 (2648). The selected record loads one
   31 × 41 matrix at a time. Yellow marks the primary letters. The summary
   describes returned records only. An amber partial result is not a total.
3. Enter `ARB` as **Término asociado** in Latin and choose **Buscar en matrices**.
   All 11 primary windows should match. Navigate the filtered results:
   the first matrix highlights 0:30 → 1:16 → 2:2 in green. **Quitar filtro**
   restores primary navigation. Changing the term or starting a new primary
   search discards the filter; cancellation never publishes a partial set.
4. Choose **Limpiar** and search Hebrew `בראשית` with maximum skip 1. Expect
   one hit at position 1. In its matrix use **Localizar** with `ברא`:
   six straight lines and three shared cells for this dataset. Green marks
   secondary cells; gray marks shared cells.
5. Expand **Referencias del lector** for individual positions. **Guardar JSON**
   exports the selected result, its matrix, metadata, secondary paths and
   currently loaded references. **Imprimir** opens the browser print dialog.

The [engine](backend/ENGINE.md) preserves signed witnesses, duplicates and
native caps. Web-only filters include minimum skip, direction and reduced
record limit. The [API](backend/README.md) returns one-based corpus positions;
matrix keys are zero-based row:column. Latin input may expand into multiple
letters. Matching normalizes Hebrew finals; matrices retain the raw letters.

## Test

From `backend`, use an environment with `httpx` installed for transport tests.
The full suite also reads local static references
`analysis/legacy/native/model-06/{cases,results}.json` outside Git. Tests never
launch the desktop executable. With only the public sources, run the pure
`test_native_search.py` and `test_primary_input.py` suites and the frontend tests.

```powershell
python -B -m unittest discover -s tests -v
Set-Location ../frontend
node --experimental-strip-types --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
```

If Windows command shims cannot resolve ESLint or TypeScript, verify Node is
on a usable shell PATH. Alternatively run `node node_modules/eslint/bin/eslint.js .`,
`node node_modules/typescript/bin/tsc -b` and
`node node_modules/vite/bin/vite.js build` directly in `frontend`.

## Compatibility limits

**Buscar en matrices** searches the primary records actually returned, in order,
for one standard term at variable strides. **Localizar** is a separate web
extension for adjacent letters on the selected matrix. The desktop check
covers one primary and three associated Latin terms, not every input,
thematic search or date mode. Reader labels are partial;
book-restricted search and a global verse alignment are not implemented.
Descriptive counts do not estimate statistical significance or support
interpretations of hidden messages. The old help may describe features
unavailable on the web. See the [verification record](VERIFICATION.md)
and [reconstruction notes](docs/ingenieria-inversa.md) for evidence and gaps.
