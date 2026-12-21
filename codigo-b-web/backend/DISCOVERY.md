# Matrix discovery

POST `/api/v1/search/discover` with one existing search result:

```json
{"window":{"position":63353,"distance":1357,"length":7},"mode":"adjacent","minimum":4}
```

The native matrix reader determines the rows and primary cells even for short skips, backwards results and off-center entries. The vocabulary comes from the five local Hebrew reader files, with final forms normalized. `minimum` is 3 or 4 (default 4). `adjacent` returns all straight paths without row wrapping. `stride` returns one accepted path per word, preferring the submitted orientation, then reversed; cells follow word order. One request covers one matrix only. A missing reader is not a successful empty search.

`items` contains Hebrew `word`, Spanish `gloss` (or null), ordered `cells` and the exact subset of primary `crossings`, as zero-based row:column strings. `vocabulary` counts eligible forms, not matches. See [translation limits](DISCOVERY_LEXICON.md). No inference about meaning, intention or probability follows from a match. No remote translation service is used.

GET `/api/v1/search/readings` returns editorial labels and fragment context for
local display of existing snapshots. The browser never submits archived queries
to this endpoint. A non-null `fragment` means the gloss describes a possible
whole reader form, not an independent word in the matrix.

POST `/api/v1/search/suggestions` accepts the same window, mode and minimum.
It returns `terms` (tested labels) and `suggestions` with language, label,
pattern, cells and crossings. Patterns are in `word`. Spanish, English and
abbreviations use the existing standard Latin input transform, never reverse
translation. A collision is possible. Ordered stride coordinates follow
the manual association convention. No secondary query is needed per term.

The editorial word lists include a **selection**, not full text, checked against
[Psalms 23](https://www.mechon-mamre.org/p/pt/pt2623.htm),
[Proverbs 1](https://mechon-mamre.org/p/pt/pt2801.htm) and
[Isaiah 2](https://mechon-mamre.org/p/pt/pt1002.htm). Their words are tested
against Pentateuch matrices. No new ELS corpus or cross-book offsets have
been introduced. We did not copy or query word lists through Morfix
([usage conditions](https://android.morfix.co.il/ver5-4/about/license.htm)).

The independent BITCOIN report is a regression oracle, not a runtime dependency. Reproduce checks from the backend directory: `python -B -m unittest discover -s tests -p "test_*discovery*.py" -v`.

If no gloss is available, `baseHint` can show a **possible** shorter dictionary form after removing one common prefix. This is a spelling heuristic, not a translation of the original word. The “Con traducción” filter excludes these hints. Unknown words remain in the inventory.
