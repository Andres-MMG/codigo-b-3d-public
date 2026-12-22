# Geometry controls

`prepareMirrors` computes local reflection masks for a sequence of sheets. Run `0`
uses the supplied letters; runs `1` through `999` use deterministic per-sheet
shuffles with primary cells fixed. It shares the sheet-pattern candidate windows,
normalization, seed, and shuffle sequence, so controls are reproducible without
changing the existing 99-pattern control results.

Each `MirrorMask.cells` array contains alternating flattened `row * 41 + column`
mirror partners. `letters` is the equally indexed normalized letter string.

`strictCoreSize` builds only two kinds of edges: a selected mirror pair within a
sheet and equal normalized letters at the same flattened coordinate in adjacent
sheets. It repeatedly removes nodes with fewer than two remaining edges. Nodes
from different sheets are distinct even when they share a coordinate.
