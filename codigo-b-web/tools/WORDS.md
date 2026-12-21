# Offline BITCOIN Word Concordance

`bitcoin_words.py` independently reads the verified CP1255 canonical corpus and the five local reader text files. It does not import the web application, invoke the desktop executable, call an API, or use non-standard Python packages.

The tool creates 31×41 grids from the supplied one-based `(position, distance)` records using the declared centered modulo formula. It extracts normalized (final-form-insensitive) reader words and searches every grid for exhaustive adjacent straight paths in eight directions. Grid boundaries stop every path, so rows never wrap.

Run from the repository root:

```text
python -B -X utf8 codigo-b-web/tools/bitcoin_words.py --output informes
```

The tool refuses to overwrite any of its three output files. The generated reports are local only; do not commit them. Coordinates count rows from the top and columns from the physical left, starting at zero.

- `BITCOIN-palabras.html` and `BITCOIN-palabras.csv`: all adjacent straight paths. Select a row to see the letters; the blue primary axis covers column 20, rows 12–18. The optional overlap filter also counts intersections with unrelated words. The glosses are a limited editorial aid, not automatic translation.
- `BITCOIN-asociaciones.csv`: one eligible variable-stride path per normalized reader form per page, in reading order. This is a separate rule, not an additional count to add to adjacent hits. The independent enumerator extends dictionary prefixes at each stride, keeps the first textual candidate per start, applies the legacy column guard and prefers forward orientation over reverse. The default minimum is four letters for both methods; `--minimum-length` can lower this to two for adjacency and three for variable strides. Three-letter controls such as ARB are therefore not in the default inventory.

References show where a token occurs **in the dictionary**, not where noncontiguous letters originated. Word boundaries are not required in the grid; horizontal matches can be ordinary fragments of the source text. Neither matches nor crossings establish intention, statistical significance or a relationship to Bitcoin.
