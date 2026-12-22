# Sheet pattern exploration

`SheetPatterns` is an opt-in drawer for a displayed matrix. It searches bounded 4×4 to 12×12 local areas for exact horizontal or vertical reflection pairs. Hebrew final letters compare as their regular form (`ך`/`כ`, etc.), while every reported coordinate remains the original displayed cell.

The primary path is excluded from both observed scoring and 99 deterministic shuffled controls. Controls preserve the grid shape, primary-path positions, and non-primary letter counts; they run the same candidate areas. The panel reports the strongest pair count, the maximum and mean control count, and how many controls meet or exceed it.

This is a geometry diagnostic only. It never generates, recognizes, or infers a semantic image, and a repeated-letter symmetry is not evidence of intention or meaning. Clicking the marking control sends only cells belonging to exact contributing pairs; clearing sends an empty list.