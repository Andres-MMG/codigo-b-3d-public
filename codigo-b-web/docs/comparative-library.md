# Compare independent texts

Open **Biblioteca** (or append `#biblioteca` to the app URL). Pick the alphabet,
select one or more texts, enter 3–25 letters and set the inclusive absolute
skip interval. Runs happen in a dedicated, cancellable browser worker.
Switching sections cancels a running comparison but keeps completed results,
selections, local imports and a draft per alphabet in the current page's memory.
Reloading clears them. No draft or local file is added to the URL.
Use localhost or HTTPS for file verification. The original **Explorar** and
**Vista 3D** are unchanged.

## Reproduce a comparison

1. Choose **Hebreo**. Select only **Pentateuco · WLC**. Optionally open the
   private `install/DATOS/BIBLIA/PENTA.H` via the file picker. Only the exact
   original SHA-256 is accepted, decoded as Windows-1255. It is never bundled.
2. Enter תורה and set skips 2–100. Select **Sin mezclas**, leave equal lengths off,
   and run. Expect 1,923 directed occurrences for WLC (304,850 letters) and
   1,907 for the verified original (304,858). These are ordinary ELS, not
   the desktop matrix filter. Positions are one-based within each edition,
   never cross-edition verse references.
3. For a literary comparison switch to **Latino · inglés**, select both
   English translations and explicitly check **Moby-Dick**. Try LOVE, 2–20,
   nine shuffles. The control has its own result; no texts are concatenated.
   Equal lengths takes the first N letters of each text, where N is the
   shortest selected length. That is a prefix comparison, not a random sample.

To verify cancellation, start LOVE with all three English editions, skips
2–72 and nine shuffles. Click **Cancelar cálculo** during the scan. The
inputs should unlock with no pending calculation and no stale results.
Change the range to 2–20 and run again. Expect 15, 8 and 126 occurrences,
respectively, when using full texts. Leaving the library also ends a scan.

## Interpretation and limits

- Rate = hits per million valid directed starting positions across all skips.
  Both directions count, including for palindromes. The disclosure shows up
  to 12 examples, the full counts, probe times and file digest.
- Each independently analyzed edition uses a reproducible sequence of
  letter shuffles with seed 1729. The displayed mean is in hits, not rates.
  Empirical upper tail = (1 + shuffles with count ≥ observed) / (1 + shuffles).
  Nine shuffles cannot resolve below 10%. This exploratory comparison does
  not control for multiple queries, style, language or word structure.
- WebGPU is optional. With shuffles enabled, a timed parity check decides
  whether to use it. Cancel or leave the tab to stop; results from a stopped
  worker are discarded. See [engine methodology](comparison-engine.md).
- Up to 200 adjacent skips in 1–10,000. Per-run work limit:
  total analyzed letters × number of skips × (1 + shuffles) ≤ 800 million.
- Local TXT: UTF-8, one alphabet, Hebrew base letters or decomposable Latin
  A–Z, no spaces, punctuation, numbers or marks in the normalized stream.
  The Gutenberg outer delimiters are stripped when detected. Local imports
  (at most five, 5 MiB / 1.5 million letters each) live only in memory until
  removed or the library closes. File names and text are not sent to the API.
- [Public editions, attribution and rebuild](library-editions.md).
  To roll back the new UI, revert the library integration unit first;
  the engine and public-data units are independent of the original search.
