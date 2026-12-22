def native_row_spans(size: int, start: int) -> tuple[range, ...]:
    """Recovered one-boundary seek/read plans; no arbitrary modulo fallback."""
    def read(at: int, count: int) -> range:
        if not 1 <= at <= size or count < 0 or at + count - 1 > size:
            raise ValueError("La ventana excede los planes de lectura originales verificados.")
        return range(at, at + count)

    if start <= -40:
        return (read(size + start, 41),)
    if start < 1:
        tail = 1 - start
        return read(size + start, tail), read(1, 41 - tail)
    if start > size:
        return (read(start - size, 41),)
    if start + 40 > size:
        tail = size - start + 1
        return read(start, tail), read(1, 41 - tail)
    return (read(start, 41),)


def read_native_row(text: str, start: int) -> str:
    return "".join(text[span.start - 1:span.stop - 1] for span in native_row_spans(len(text), start))


def build_matrix_view(text: str, position: int, skip: int, length: int) -> dict:
    if not 1 <= position <= len(text) or not 1 <= skip <= 10000 or not 3 <= length <= 25:
        raise ValueError("Invalid ordinary matrix domain")
    if skip < 41:
        numerator = 41 - (skip * (length - 1) + 1)
        u = (abs(numerator) // 2) * (-1 if numerator < 0 else 1)
        r, row_stride, cell_step = 15, 41, skip
    else:
        u, r, row_stride, cell_step = 20, (31 - length) // 2, skip, 41
    origin = position - u - row_stride * r
    anchor = 41 * r + u + 1
    row_starts = [origin + row_stride * row for row in range(31)]
    highlights = [anchor - 1 + cell_step * index for index in range(length)]
    if any(not 0 <= cell < 1271 for cell in highlights):
        raise ValueError("Native highlight expression is outside the supported matrix")
    return {
        "rows": [read_native_row(text, start) for start in row_starts],
        "highlightPrimaryCells": [f"{cell // 41}:{cell % 41}" for cell in highlights],
        "highlightSecondaryCells": [], "skip": skip,
        "origin": origin, "anchor": anchor, "cellStep": cell_step, "rowStarts": row_starts,
    }
