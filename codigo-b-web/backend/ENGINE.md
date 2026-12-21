# Ordered bitset search

The application service `app.services.els.search_els` owns normalization, endpoint
orientation, budget accounting and record ordering. Its `PairIndex` port receives
plain values and a checkpoint, not a web request or a file. The default adapter
is `app.services.bitset_engine.candidate_pairs`. The HTTP layer and the corpus
reader are outer adapters. No runtime dependency on the forensic model.

## Correctness before speed

1. Align letter-position bitsets with integer shifts for each admissible step.
   A set bit surviving every intersection is an exact match, with no wrap.
2. Convert both signs back to the original witness (p, q), including the
   asymmetric short-step guard. Restore p-major, q-minor order *before* applying
   the output cap. Do not deduplicate palindromes or reverse the canonical start.
3. Keep at most 20,000 pairs in the optimized buffer. A dense input falls back
   to streaming the ordered prefix. Explicit reduced work budgets use that
   streaming path too. A timeout during the unordered phase returns no
   misleading subset. Checkpoints honor cancellation.
4. Work units count covered endpoint pairs including positions excluded in
   bulk, not CPU instructions. The default bound is 80M with a 90s deadline,
   M <= 10,000 and at most 10,000 records. The most frequent letter occurs
   31,538 times; its M=10,000 local pair count and the search regressions can
   be checked independently. The previous 50M boundary cut off valid searches.

## Reproduce

From the backend, run `python -B -m unittest discover -s tests -p test_bitset_engine.py -v`.
With local model data, repeat for `test_primary_reference.py`. The latter
compares every record and signed witness, not just counts, to static evidence.
In a fresh local process with PENTA.H already loaded, first/repeat measurements:

| Input | Old observed | New seconds | Records | Covered pairs |
| --- | --- | --- | ---: | ---: |
| BITCOIN, Latin, standard | ~17 s | 0.870 / 0.726 | 11 | 28,728,779 |
| יהוההוא, Hebrew, standard | ~30 s, partial | 0.955 / 0.919 | 405 | 53,407,942 |

Both directions, skips 1–10,000. These are machine-specific observations,
not latency guarantees. Twelve additional comparisons against the baseline
matched all fields including cap metadata and work counts.

## Language choice

Keep Python now: the expensive intersections already operate on packed
integers. First profile uncached searches, dense prefixes, serialization and
multiple clients. If search CPU remains the limiting factor, benchmark a Rust
adapter at the pair-index port against the same oracle, including data transfer
and packaging cost. Consider Go if a separate service or standalone distribution
becomes the goal; a second process is not needed for this local workflow. Neither
language has been benchmarked here. Rollback boundary: the search service, index
adapter and its tests together; reverting restores the former partial cutoff.
