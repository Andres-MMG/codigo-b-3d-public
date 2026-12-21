from bisect import bisect_left, bisect_right
from dataclasses import dataclass
from functools import lru_cache
from time import monotonic
from collections.abc import Callable
from typing import Protocol

from .bitset_engine import candidate_pairs
from .transliteration import HEBREW_FINAL_MAP

# Covers every endpoint pair in the verified corpus at M <= 10000.
MAX_WORK_UNITS = 80_000_000
MAX_RESULTS = 10_000
DEFAULT_MAX_RESULTS = MAX_RESULTS
MAX_SECONDS = 90.0


class SearchCancelled(Exception):
    """Caller withdrew the request, not a completed or partial result."""


class PairIndex(Protocol):
    def __call__(self, text: str, chosen: str, minimum: int, maximum: int,
                 signs: tuple[int, ...], checkpoint: Callable[[], None],
                 buffer_limit: int) -> list[tuple[int, int]] | None: ...


@dataclass
class SearchOutcome:
    hits: list[dict]
    work_units: int = 0
    partial: bool = False
    reason: str | None = None
    orientation_reversed: bool = False
    selected_pattern: str = ""


@lru_cache(maxsize=2)
def occurrence_indexes(text: str) -> dict[str, tuple[int, ...]]:
    positions: dict[str, list[int]] = {}
    for position, char in enumerate(text):
        positions.setdefault(char, []).append(position)
    return {char: tuple(values) for char, values in positions.items()}


def search_els(
    text: str, pattern: str, min_skip: int, max_skip: int, direction: str,
    *, max_results: int = DEFAULT_MAX_RESULTS, work_limit: int = MAX_WORK_UNITS,
    deadline_seconds: float = MAX_SECONDS, clock=monotonic,
    cancelled: Callable[[], bool] = lambda: False, index_pairs: PairIndex = candidate_pairs,
) -> SearchOutcome:
    if not 3 <= len(pattern) <= 25 or not 1 <= min_skip <= max_skip <= 10000:
        raise ValueError("Processed length 3..25 and a positive distance range <=10000 are required")
    if direction not in {"forward", "backward", "both"}:
        raise ValueError("Unknown search direction")
    if not 1 <= max_results <= MAX_RESULTS or not 1 <= work_limit <= MAX_WORK_UNITS:
        raise ValueError("Search limits exceed the server's hard caps")
    if not 0 <= deadline_seconds <= MAX_SECONDS or len(text) > 304858:
        raise ValueError("Search domain exceeds the server's hard caps")

    started = clock()

    def checkpoint():
        if cancelled():
            raise SearchCancelled
        if clock() - started >= deadline_seconds:
            raise TimeoutError

    if cancelled():
        raise SearchCancelled
    text = text.translate(HEBREW_FINAL_MAP)
    pattern = pattern.translate(HEBREW_FINAL_MAP)
    indexes = occurrence_indexes(text)
    count = lambda char: len(indexes.get(char, ()))
    reverse = count(pattern[-1]) * count(pattern[-2]) < count(pattern[0]) * count(pattern[1])
    chosen = pattern[::-1] if reverse else pattern
    outcome = SearchOutcome([], orientation_reversed=reverse, selected_pattern=chosen)
    second = indexes.get(chosen[1], ())
    length, corpus_length = len(chosen), len(text)

    def stop(reason: str) -> SearchOutcome:
        outcome.partial, outcome.reason = True, reason
        return outcome

    signs = tuple(sign for sign in (1, -1) if direction == "both"
                  or (direction == "forward") == ((sign > 0) != reverse))
    first = indexes.get(chosen[0], ())

    def add_hit(p: int, q: int):
        step = q - p
        positions = [p + offset * step for offset in range(length)]
        if reverse:
            positions.reverse()
        outcome.hits.append({
            "start": min(positions[0], positions[-1]), "skip": abs(step),
            "p": p + 1, "q": q + 1, "signed_step": step,
            "direction": "forward" if (step > 0) != reverse else "backward",
            "positions": positions, "sequence": pattern,
        })

    cap = "native_cap" if max_results == MAX_RESULTS else "result_limit"
    try:
        checkpoint()
        # Small explicit budgets must stop without doing an exhaustive scan.
        pairs = None if work_limit < MAX_WORK_UNITS else index_pairs(
            text, chosen, min_skip, max_skip, signs, checkpoint, 2 * MAX_RESULTS)
        cursor = 0
        for number, p in enumerate(first):
            if number % 256 == 0:
                checkpoint()
            lower = bisect_left(second, p - max_skip)
            upper = bisect_right(second, p + max_skip)
            allowed = min(upper - lower, work_limit - outcome.work_units)
            if pairs is not None:
                # Account for the exact p/q prefix even on a capped result.
                while cursor < len(pairs) and pairs[cursor][0] == p:
                    q = pairs[cursor][1]
                    if not allowed or q > second[lower + allowed - 1]:
                        break
                    cursor += 1
                    add_hit(p, q)
                    if len(outcome.hits) == max_results:
                        outcome.work_units += bisect_right(second, q) - lower
                        return stop(cap)
            else:
                # Dense patterns: walk the ordered prefix with bounded memory.
                for i in range(lower, lower + allowed):
                    if (i - lower) % 2048 == 0:
                        checkpoint()
                    q = second[i]
                    d = q - p
                    if abs(d) < min_skip or (d < 41 and d * (length - 1) + 1 > 41):
                        continue
                    if (1 if d > 0 else -1) not in signs:
                        continue
                    if not 0 <= p + d * (length - 1) < corpus_length:
                        continue
                    for offset in range(2, length):
                        if text[p + offset * d] != chosen[offset]:
                            break
                    else:
                        add_hit(p, q)
                        if len(outcome.hits) == max_results:
                            outcome.work_units += i - lower + 1
                            return stop(cap)
            outcome.work_units += allowed
            if allowed < upper - lower:
                return stop("work_limit")
        checkpoint()
    except TimeoutError:
        return stop("time_limit")
    return outcome
