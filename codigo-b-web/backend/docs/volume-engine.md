# Volume engine

`scan_volume` scans normalized Hebrew text in a conceptual lattice where the
linear index is `x + width * y + width * height * z`. A vector `(dx, dy, dz)`
has linear step `dx + width * dy + width * height * dz`. Every candidate checks
endpoint coordinates before it is returned. Every intermediate coordinate is
an affine point between valid endpoints, so a path cannot wrap across an x, y,
or z edge.

Without an explicit vector the engine enumerates every viable lattice vector
whose positive linear step is inside the requested range, then scans both
reading senses. With an explicit vector it scans exactly that signed vector;
the ordinary skip range is deliberately ignored.

The engine reuses `bitset_engine.letter_bits` for candidate starts. It never
uses the desktop pair search because that search retains a legacy short-skip
exception that is not valid for this lattice. A request has a deterministic
per-pattern budget derived from 200,000 mask operations and retains at most
1,500 paths per pattern. Reaching either boundary sets `partial`.

`counts` is calculated before the UI cap. Crossings are calculated over every
retained path before UI truncation; then no more than 120 paths are returned.
Intersection partners are selected first, deeper vectors next, and terms are
selected round-robin for deterministic balance. `shared` is recomputed from
the returned paths, while `crossings` reports the pre-cap distinct-position
total.
