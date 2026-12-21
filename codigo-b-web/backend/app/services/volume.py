"""Bounded 3-D ELS scanning over the canonical linear corpus."""
from collections import defaultdict

from .bitset_engine import letter_bits
from .transliteration import HEBREW_FINAL_MAP

MAX_LINES_PER_TERM = 1_500
MAX_OUTPUT_PATHS = 120
MAX_MASK_OPERATIONS = 200_000


def scan_volume(text: str, patterns: list[str], width: int, height: int,
                minimum: int, maximum: int,
                vector: tuple[int, int, int] | None = None) -> dict:
    """Find bounded, non-wrapping 3-D straight paths in normalized Hebrew text."""
    normalized_text = text.translate(HEBREW_FINAL_MAP)
    normalized_patterns = _validate(normalized_text, patterns, width, height, minimum, maximum, vector)
    all_paths: list[dict] = []
    counts: list[int] = []
    partial = False
    depth = (len(normalized_text) + width * height - 1) // (width * height)

    for term, pattern in enumerate(normalized_patterns):
        directions = _directions(width, height, depth, len(pattern), minimum, maximum, vector)
        paths, term_partial = _scan_term(normalized_text, pattern, term, directions, vector is None,
                                         MAX_MASK_OPERATIONS // len(normalized_patterns), width, height)
        all_paths.extend(paths)
        counts.append(len(paths))
        partial |= term_partial

    crossings = _crossings(all_paths)
    selected = _select_paths(all_paths, crossings)
    return {
        "paths": selected, "counts": counts, "partial": partial,
        "shared": sorted(_crossings(selected)), "crossings": len(crossings),
        "limited": len(all_paths) > MAX_OUTPUT_PATHS,
    }


def _validate(text, patterns, width, height, minimum, maximum, vector):
    if not isinstance(text, str) or not text:
        raise ValueError("A non-empty normalized Hebrew text is required")
    if not isinstance(patterns, list) or not 1 <= len(patterns) <= 4:
        raise ValueError("One to four distinct patterns are required")
    values = (width, height, minimum, maximum)
    if not all(isinstance(value, int) and not isinstance(value, bool) for value in values):
        raise ValueError("Dimensions and linear skips must be integers")
    if not 2 <= width <= 160 or not 2 <= height <= 160:
        raise ValueError("Width and height must be between 2 and 160")
    if not 1 <= minimum <= maximum <= 10_000:
        raise ValueError("The linear skip range must be within 1..10000")
    normalized = []
    for pattern in patterns:
        if not isinstance(pattern, str):
            raise ValueError("Patterns must be normalized Hebrew strings")
        value = pattern.translate(HEBREW_FINAL_MAP)
        if not 3 <= len(value) <= 25 or any(not "א" <= char <= "ת" for char in value):
            raise ValueError("Patterns must contain 3..25 normalized Hebrew letters")
        normalized.append(value)
    if len(set(normalized)) != len(normalized):
        raise ValueError("Patterns must be distinct after normalization")
    if vector is not None:
        valid_vector = isinstance(vector, tuple) and len(vector) == 3 and all(
            isinstance(value, int) and not isinstance(value, bool) for value in vector
        )
        if not valid_vector:
            raise ValueError("A vector must be an exact integer (dx, dy, dz) tuple")
        if vector == (0, 0, 0) or _linear_step(vector, width, height) == 0:
            raise ValueError("The vector must have a non-zero linear step")
    return normalized


def _directions(width, height, depth, pattern_length, minimum, maximum, explicit):
    if explicit is not None:
        if any(abs(delta) * (pattern_length - 1) >= extent
               for delta, extent in zip(explicit, (width, height, depth))):
            return {}
        return {_linear_step(explicit, width, height): [explicit]}
    span = pattern_length - 1
    limits = ((width - 1) // span, (height - 1) // span, (depth - 1) // span)
    directions: dict[int, list[tuple[int, int, int]]] = defaultdict(list)
    for dz in range(-limits[2], limits[2] + 1):
        for dy in range(-limits[1], limits[1] + 1):
            for dx in range(-limits[0], limits[0] + 1):
                linear = dx + dy * width + dz * width * height
                if minimum <= linear <= maximum:
                    directions[linear].append((dx, dy, dz))
    return {step: sorted(vectors) for step, vectors in directions.items()}


def _scan_term(text, pattern, term, directions, include_reverse, mask_budget, width, height):
    masks = {letter: letter_bits(text, letter) for letter in set(pattern)}
    if any(not masks[letter] for letter in pattern):
        return [], False
    paths: list[dict] = []
    mask_operations = 0
    orientations = ((pattern, 1), (pattern[::-1], -1)) if include_reverse else ((pattern, 1),)
    for linear, vectors in sorted(directions.items(), key=lambda item: (abs(item[0]), item[0])):
        for oriented, sign in orientations:
            next_cost = len(pattern) - 1
            if mask_operations + next_cost > mask_budget:
                return paths, True
            mask_operations += next_cost
            starts = _matching_starts(masks, oriented, linear)
            if not starts:
                continue
            for start in _bit_positions(starts):
                original_start = start if sign > 0 else start + (len(pattern) - 1) * linear
                for candidate in vectors:
                    direction = candidate if sign > 0 else tuple(-part for part in candidate)
                    if not _fits(original_start, direction, len(pattern), width, height, len(text)):
                        continue
                    paths.append(_path(term, original_start, direction, len(pattern), width, height))
                    if len(paths) == MAX_LINES_PER_TERM:
                        return paths, True
    return paths, False


def _matching_starts(masks, pattern, linear):
    starts = masks[pattern[0]]
    if linear > 0:
        for offset, letter in enumerate(pattern[1:], 1):
            starts &= masks[letter] >> (offset * linear)
    else:
        distance = -linear
        for offset, letter in enumerate(pattern[1:], 1):
            starts &= masks[letter] << (offset * distance)
    return starts


def _bit_positions(bits):
    while bits:
        lowest = bits & -bits
        yield lowest.bit_length() - 1
        bits ^= lowest


def _fits(start, vector, length, width, height, text_length):
    plane = width * height
    z, within_plane = divmod(start, plane)
    y, x = divmod(within_plane, width)
    span = length - 1
    end_x, end_y, end_z = x + span * vector[0], y + span * vector[1], z + span * vector[2]
    if not (0 <= end_x < width and 0 <= end_y < height and end_z >= 0):
        return False
    return start + span * _linear_step(vector, width, height) < text_length


def _path(term, start, vector, length, width, height):
    linear = _linear_step(vector, width, height)
    return {"term": term, "positions": [start + offset * linear + 1 for offset in range(length)],
            "step": linear, "vector": list(vector)}


def _linear_step(vector, width, height):
    return vector[0] + vector[1] * width + vector[2] * width * height


def _crossings(paths):
    terms_by_position: dict[int, set[int]] = defaultdict(set)
    for path in paths:
        for position in path["positions"]:
            terms_by_position[position].add(path["term"])
    return {position for position, terms in terms_by_position.items() if len(terms) > 1}


def _select_paths(paths, crossings):
    grouped: dict[bool, dict[int, list[dict]]] = {True: defaultdict(list), False: defaultdict(list)}
    for path in paths:
        grouped[any(position in crossings for position in path["positions"])][path["term"]].append(path)
    selected = []
    for is_partner in (True, False):
        queues = []
        for term in sorted(grouped[is_partner]):
            ordered = sorted(grouped[is_partner][term], key=lambda path: (
                -abs(path["vector"][2]), -abs(path["vector"][1]), -abs(path["vector"][0]),
                path["step"], path["positions"],
            ))
            queues.append(iter(ordered))
        while queues and len(selected) < MAX_OUTPUT_PATHS:
            remaining = []
            for queue in queues:
                path = next(queue, None)
                if path is not None:
                    selected.append(path)
                    remaining.append(queue)
                    if len(selected) == MAX_OUTPUT_PATHS:
                        break
            queues = remaining
        if len(selected) == MAX_OUTPUT_PATHS:
            break
    return selected
