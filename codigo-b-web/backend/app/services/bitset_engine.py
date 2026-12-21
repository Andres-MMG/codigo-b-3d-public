"""Bit-parallel ELS adapter. No files, HTTP, UI or corpus-specific constants."""
from collections.abc import Callable
from functools import lru_cache


@lru_cache(maxsize=48)
def letter_bits(text: str, letter: str) -> int:
    packed = bytearray((len(text) + 7) // 8)
    for index, char in enumerate(text):
        if char == letter:
            packed[index // 8] |= 1 << (index % 8)
    return int.from_bytes(packed, "little")


def candidate_pairs(text: str, chosen: str, minimum: int, maximum: int,
                    signs: tuple[int, ...], checkpoint: Callable[[], None],
                    buffer_limit: int) -> list[tuple[int, int]] | None:
    """Find all (p, q) or request an ordered rescan if the buffer would overflow.

    Each bit is a canonical start in the increasing coordinate system. For
    negative steps the start is the *last* letter of the chosen pattern.
    Sorting by the original witness, not the canonical start, restores the
    desktop traversal. Never expose a partially enumerated set of distances.
    """
    span = len(chosen) - 1
    masks = {letter: letter_bits(text, letter) for letter in set(chosen)}
    if not all(masks.values()):
        return []
    pairs = []
    for sign in signs:
        letters = chosen if sign > 0 else chosen[::-1]
        bits = [masks[letter] for letter in letters]
        for skip in range(minimum, min(maximum, (len(text) - 1) // span) + 1):
            if (skip - minimum) % 64 == 0:
                checkpoint()
            if sign > 0 and skip < 41 and skip * span + 1 > 41:
                continue
            matches = bits[0]
            for offset in range(1, len(bits)):
                matches &= bits[offset] >> (offset * skip)
                if not matches:
                    break
            if len(pairs) + matches.bit_count() > buffer_limit:
                return None
            while matches:
                low = matches & -matches
                start = low.bit_length() - 1
                p = start if sign > 0 else start + skip * span
                pairs.append((p, p + sign * skip))
                matches ^= low
    checkpoint()
    pairs.sort()
    return pairs
