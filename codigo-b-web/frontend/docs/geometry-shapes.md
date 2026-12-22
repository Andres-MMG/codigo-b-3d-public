# Geometry shape detection

`geometryShapes.ts` classifies only structures supported by the active graph
edges and their source point coordinates. It does not infer a drawing or hidden
message from unconnected points.

`detectShapes(points, edges)` accepts zero-based, sparse source indices. It
enumerates simple cycles from three to twelve vertices and returns
`truncated: true` when its deterministic 256-cycle ceiling is reached.

- `Rectángulo` requires opposite 3D sides to match exactly and adjacent sides
  to be perpendicular.
- `Triángulo` and `Polígono` require a closed graph cycle.
- `Círculo` requires an ordered, coplanar multi-point cycle with a stable
  centroid radius.
- `Espiral` requires an open, unbranched planar chain with monotonic radius
  and turns in one direction.

`commonShapes(a, b)` compares the full set of undirected closing edges encoded
by each shape's source indices. It is invariant to cycle rotation and reversal;
matching labels alone never make two shapes common. Open spirals are excluded.
