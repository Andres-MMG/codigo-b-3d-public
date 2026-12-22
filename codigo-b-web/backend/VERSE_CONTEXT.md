# Reader verse context

`lookup_verses(root, positions)` accepts one-based canonical letter positions
and returns one item per supplied position, in the same order. Each confirmed
item contains `book`, `chapter`, `verse`, `start`, and `end`; `start` and `end`
are inclusive. A position with no evidence returns `None`.

The crosswalk is intentionally conservative. It normalizes the entire reader
verse and labels it only if that complete string occurs exactly once in the
verified canonical corpus. It rejects short strings, repeated matches,
malformed or unordered reader metadata, overlaps, and out-of-order canonical
coordinates. Loading or verification failures return no labels rather than an
unverified claim.

This is a positional evidence aid, not a claim that every reader verse maps,
that unlabelled positions are invalid, or that another program uses the same
numbering. The initial index build is bounded to the reader verse set and is
cached per root; later lookups use binary search over confirmed spans.

## Matrix sheet references

`POST /api/v1/search/verses/sheet` accepts the existing `MatrixRequest` fields
(`position`, `distance`, and `length`). It returns exactly:

```json
{"verses":[{"book":"genesis","chapter":1,"verse":1,"start":1,"end":28,"cells":[0]}],"unverified":0}
```

`cells` uses the native 31×41 row-major flattening: zero-based `row * 41 +
column`. Each verse's cells are ordered by ascending canonical position, which
can differ from display order at a native wrap. `unverified` counts visible
cells for which the conservative crosswalk has no verified verse label. The
response never includes raw corpus letters.

The sheet uses the same recovered row read plans as the matrix endpoint. A
one-boundary native wrap is retained; unsupported multi-wrap/overflow plans
fail rather than being normalized with modulo arithmetic.
