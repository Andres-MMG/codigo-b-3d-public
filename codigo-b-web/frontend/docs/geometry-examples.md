# Native stack experiment · 28 example searches

Local replay using the checked Pentateuch, existing example settings in
`searchExamples.ts`, both directions, original sheet order, 31 × 41 native
matrices. The three ALIEN entries are **one** primary sample, not replications.
There are 24 distinct primary configurations. No corpus files are included here.

For each distinct primary, run `prepareMirrors` on the rows and primary cell IDs,
then `study(mirrorCloud(sample(0)))` and `sampleControls` with the observed
point and unit-square counts. The controls repeat the selection of up to 480
candidate windows per sheet, not the original text search. The two rates
are exploratory, not corrected for selection of rules or searches.

The table gives mirroring sites, strict surviving points, strict closed figures,
and how many of those figures retained **all original edges** under each other
rule. Neighbourhoods 3×3 and 26 include forced reflection links; axes and unit
distance do not. Controls count at least the observed number of strict points;
a zero threshold is uninformative (all 999 tie or exceed it).

|Primary|Secondary used for separate route check|Skip|Sheets|Sites|Points|Figures|3×3|26|Axes|Unit|Controls / 999|
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
|ALIEN|MARTE|1–25|30|510|8|2|2|2|2|1|11|
|ALIEN|MARTA|1–25|30|510|8|2|2|2|2|1|11|
|VATICANO|PAPA|1–10000|2|36|0|0|0|0|0|0|999|
|FUTURO|HUMANO|1–2000|60|986|4|1|1|1|0|0|297|
|EGIPTO|NILO|1–500|2|30|0|0|0|0|0|0|999|
|FARAON|MAR|1–500|15|242|0|0|0|0|0|0|999|
|PIRAMIDE|NILO|1–10000|1|14|0|0|0|0|0|0|999|
|ALIEN|NAVE|1–25|30|510|8|2|2|2|2|1|11|
|ESFERA|ORBE|1–1000|3|48|0|0|0|0|0|0|999|
|GALAXIA|SOL|1–10000|1|14|0|0|0|0|0|0|999|
|COSMOS|SOL|1–1000|1|16|0|0|0|0|0|0|999|
|GUERRA|PAZ|1–1000|12|212|0|0|0|0|0|0|999|
|GUERRA|ARMA|1–1000|12|212|0|0|0|0|0|0|999|
|מלחמה|שלום|1|36|606|0|0|0|0|0|0|999|
|TIEMPO|VIAJE|1–1000|44|724|0|0|0|0|0|0|999|
|FUTURO|VIAJE|1–2000|60|986|4|1|1|1|0|0|297|
|PORTAL|LUZ|1–1000|15|274|4|1|1|1|0|0|82|
|שערהשמים|סלם|1|1|14|0|0|0|0|0|0|999|
|MENTE|ALMA|1–25|11|176|0|0|0|0|0|0|999|
|נפשחיה|חיים|1|8|142|0|0|0|0|0|0|999|
|רוחאלהים|מים|1|5|76|0|0|0|0|0|0|999|
|יצחקרבין|רוצחאשרירצח|4772|1|16|0|0|0|0|0|0|999|
|הנשיאקנדי|דאלאס|3824|1|14|0|0|0|0|0|0|999|
|פרלהרבור|הוואי|6158|1|14|0|0|0|0|0|0|999|
|היטלר|נאצי|3|1|18|0|0|0|0|0|0|999|
|לינקולן|—|131|1|18|0|0|0|0|0|0|999|
|COVID19|CRIMEN|1–10000|2|30|0|0|0|0|0|0|999|
|BITCOIN|—|1–10000|11|186|0|0|0|0|0|0|999|

## Which figures survived?

Coordinates below use **one-based sheets, zero-based rows and columns**.
- ALIEN: sheets 9–10, column 23, rows 13 and 22 (ע): a 9 × 1 rectangle.
  The same sides exist under the nearest-axis construction, not unit distance.
  Column 27, rows 17 and 18 (ו): a 1 × 1 square retained by all five constructions.
  **32/999** shuffles had at least one strict unit square somewhere in the stack;
  **11/999** had at least eight retained points. These are different statistics.
  Disabling mirror edges alone in the same-position graph leaves no cycle.
- FUTURO: sheets 37–38, column 30, rows 3 and 8 (א), and PORTAL: sheets
  3–4, column 24, rows 6 and 17 (א). Neither retains all edges on nearest
  axes or at unit distance. No other primary configuration had a strict cycle.
- The word-route check used the primary plus only the listed secondary with
  all matching paths, without removing the centre. ALIEN + MARTE produced
  164 distinct route sites and **no** strict cycle. The rectangles above come
  from the surrounding mirror sample, not from the literal two word paths.
  BITCOIN here uses only its main route, and COVID19 only CRIMEN in addition;
  the browser may also preselect further words. Single-sheet searches cannot
  form an inter-sheet cycle under the strict rule.

Alternative cycle totals can be truncated in dense graphs; the comparison
instead checks each strict source edge directly in the alternative graph.
Exploratory geometry depends on alignment, sampling, sheet spacing and order.
No hidden drawing or intentional message follows from these counts.
