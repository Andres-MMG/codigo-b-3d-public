# Result stack analysis

`analyze_stack` receives already selected native `MatrixRequest` windows and rebuilds
only those matrices with `build_matrix_view`. Every layer must contain the same
highlighted primary word (the reverse orientation is allowed); no ELS or volume
search is performed.

The result preserves submitted layer order, computes at most three desktop-style
associations per layer, and discovers vocabulary paths in-plane and across adjacent
sheets. Cross-sheet paths use only one signed sheet step and adjacent row/column
steps, never wrap. Findings are bounded per crossing/scope group while their counts
remain complete.

An optional normalized Hebrew `alignPattern` enables registration for centered odd
vertical paths. Layers whose visible path is reversed are reflected by reversing the
entire row list and reflecting highlight rows; associations always retain the native
2-D coordinates. `aligned` reports whether every layer is registered to the target,
and each layer reports whether it was flipped plus its complete in-plane totals.
