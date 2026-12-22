# Local geometric reconstruction

Open **Vista 3D → Laboratorio 3D** with one to 64 loaded sheets. The browser
analyses native rows (undoing viewer flips), in returned sheet order. X is column,
Y is row, Z is sheet index. Rows and columns start at zero; sheets are labelled
from one. A unit of depth means one result, not a physical distance or text skip.
Only a bundled worker and local calculations are used after loading the stack.

- **Espejos** takes the winning reflection in each sheet, excluding primary cells.
  **Palabras** takes the primary plus checked associations and manual marks,
  merging coincident sites and retaining their labels. Removing the shared centre
  is optional. No associations affect the mirror selection or its controls.
- **Estricta** starts with the winning pairs and adds equal letters in the same
  position on consecutive sheets. Repeatedly peel vertices with degree below two.
  **Hojas vecinas** expands the adjacent-sheet window to 3×3. **26 vecinos**
  also includes touching cells in the same sheet. These rules are nested.
- **Ejes libres** links immediate occupied successors on each Cartesian axis;
  **Distancia 1** uses only a Euclidean unit step. Neither enforces mirror edges
  or letter equality. These are alternative constructions, not statistically
  independent trials: the sample is shared. A source cycle survives if every
  original undirected edge exists; a similar silhouette elsewhere does not count.
- Custom filters use normalized Hebrew letters, ordinal 1–22, standard values
  1–400, ordinal digital root or single-letter pitch from the existing word score.
  Optional mirror links are added regardless of filter. Neighbour counts use
  physical source positions before filtering. Folds reflect onto the winning
  half-window for display only; voxels are glyphs, not interpolated samples.
- Controls: see [sampling](geometry-controls.md). For each of 999 full replays
  count retained strict points and strict unit squares separately. An inter-sheet
  unit square requires the same unit mirror pair with matching letters in both
  consecutive sheets. Both counts use ties. No post-selection correction; the
  square metric is exploratory. Neither score is evidence of an intentional image.
- [Shape detection](geometry-shapes.md) is limited to 3–12 vertices per cycle,
  256 cycles or 150,000 edge visits. Non-planar loops are labelled separately,
  collinear loops excluded. Spiral candidates are open paths, not closed matches.
  Routes are capped at 1,800 sites and graphs at 20,000 edges. The UI flags
  partial results. A truncated alternative's edge set can still verify reference
  cycles without enumerating every alternative cycle. Cancelling the control
  worker stops the simulation without discarding an already observed graph.

