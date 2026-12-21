# Sheet word discoveries

`sheet_words(root, text, SheetRequest(...))` builds a short, deterministic
dictionary view for only the planes a submitted primary 3-D path actually
touches. `positions` is a list of three to twenty-five one-based canonical
positions. Its coordinates must form one signed, straight XYZ vector and every
position must fit the supplied corpus.

Each returned sheet has its zero-based `z`, a `count` before presentation
truncation, and at most twelve representative spellings. An item contains the
display word, optional Spanish `gloss`, optional reader `fragment`, normalized
`letters` in the same order as its canonical `positions`, and exact `shared`
positions with the primary path.

The scanner uses the established reader vocabulary and modern glosses. It scans
all eight adjacent directions, requires four letters, suppresses the submitted
primary path itself, and ranks crossings, translated entries, longer entries,
and nearer entries in that order. A fragment remains a fragment: it is never
reported as a translation.

Only complete real rows are sent through the normal `scan_paths` helper. A
partially filled final sheet row is scanned directly and never padded, so its
cells cannot shift into another row or become invented word positions. Discovery
is capped at 4,000 raw matches per sheet and never returns a lexicon or plane
contents.
