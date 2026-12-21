"""Build an offline word concordance for the eleven supplied BITCOIN grids."""

from __future__ import annotations

import argparse
import csv
from dataclasses import dataclass, replace
from hashlib import sha256
import json
from pathlib import Path
import re
from typing import Iterable

PENTA_SHA256 = "5841a81f12f5ec17bcd84a3d1858241cd298ddc78a2ac2386bdcb58e2e5da0ae"
PENTA_RELATIVE_PATH = Path("install/DATOS/BIBLIA/PENTA.H")
INFO_RELATIVE_PATH = Path("install/DATOS/INFO")
BITCOIN_RECORDS = (
    (67608, 8429), (63353, 1357), (106105, 4717), (111152, 4878),
    (142960, 7353), (146908, 134), (199771, 8570), (216254, 4666),
    (224245, 2562), (253915, 1798), (267593, 2648),
)
FINAL_FORMS = str.maketrans("ךםןףץ", "כמנפצ")
VERSE_RE = re.compile(r"^(\d{2})-(.+?)\s*-\s*(\d{2})$")
WORD_RE = re.compile(r"[א-ת]+")
DIRECTIONS = (("E", 0, 1), ("W", 0, -1), ("S", 1, 0), ("N", -1, 0),
              ("SE", 1, 1), ("SW", 1, -1), ("NE", -1, 1), ("NW", -1, -1))
DIRECTION_LABELS = {
    "E": "Este", "W": "Oeste", "S": "Sur", "N": "Norte",
    "SE": "Sudeste", "SW": "Sudoeste", "NE": "Nordeste", "NW": "Noroeste",
}
GLOSSES = {word.translate(FINAL_FORMS): gloss for word, gloss in {
    "אברהם": "Abraham", "יצחק": "Isaac", "יעקב": "Jacob", "ישראל": "Israel",
    "יהודה": "Judá", "מצרים": "Egipto", "ירדן": "Jordán", "אהרן": "Aarón",
    "הכסף": "el dinero / la plata", "סיני": "Sinaí", "אבנים": "piedras", "ברית": "pacto",
    "אביכם": "su padre", "השקל": "el siclo", "הזהב": "el oro", "שקלים": "siclos",
    "שלום": "paz", "חיים": "vida", "המים": "el agua", "התורה": "la Torá",
    "יוסף": "José", "הארץ": "la tierra", "פרעה": "faraón", "השמים": "los cielos",
    "ארבע": "cuatro", "הבית": "la casa", "והכסף": "y el dinero / la plata",
}.items()}


@dataclass(frozen=True)
class VocabularyEntry:
    display: str
    sources: tuple[tuple[str, int, int], ...]


@dataclass(frozen=True)
class Occurrence:
    page: int
    position: int
    distance: int
    row: int
    column: int
    direction: str
    word: str
    display: str
    sources: tuple[tuple[str, int, int], ...]
    cells: tuple[tuple[int, int], ...]
    crossings: tuple[tuple[int, int], ...] = ()

    @property
    def horizontal(self) -> bool:
        return self.direction in {"E", "W"}

    @property
    def bitcoin_crossings(self) -> tuple[tuple[int, int], ...]:
        """Cells that cross the explicitly declared seven-letter BITCOIN axis."""
        return tuple((row, column) for row, column in self.cells if column == 20 and 12 <= row <= 18)


def normalize_final_forms(value: str) -> str:
    return value.translate(FINAL_FORMS)


def load_verified_corpus(root: Path) -> str:
    raw = (root / PENTA_RELATIVE_PATH).read_bytes()
    digest = sha256(raw).hexdigest()
    if digest != PENTA_SHA256:
        raise ValueError(f"Corpus digest mismatch: {digest}")
    return raw.decode("cp1255", errors="strict")


def parse_reader_lines(book: str, lines: Iterable[str]) -> dict[str, VocabularyEntry]:
    collected: dict[str, tuple[str, set[tuple[str, int, int]]]] = {}
    for line in lines:
        match = VERSE_RE.match(line.strip())
        if not match:
            continue
        chapter, body, verse = match.groups()
        source = (book, int(chapter), int(verse))
        for original in WORD_RE.findall(body[::-1]):
            display = normalize_medial_final_forms(original)
            normalized = normalize_final_forms(display)
            if not normalized:
                continue
            first_display, sources = collected.setdefault(normalized, (display, set()))
            sources.add(source)
            collected[normalized] = (first_display, sources)
    return {
        word: VocabularyEntry(display, tuple(sorted(sources)))
        for word, (display, sources) in collected.items()
    }


def load_reader_vocabulary(root: Path) -> dict[str, VocabularyEntry]:
    merged: dict[str, tuple[str, set[tuple[str, int, int]]]] = {}
    books = ("genesis", "exodus", "leviticus", "numbers", "deuteronomy")
    for number, book in enumerate(books, start=1):
        path = root / INFO_RELATIVE_PATH / f"L{number}H.TXT"
        for word, entry in parse_reader_lines(book, path.read_text(encoding="cp1255").splitlines()).items():
            display, sources = merged.setdefault(word, (entry.display, set()))
            sources.update(entry.sources)
            merged[word] = (display, sources)
    return {
        word: VocabularyEntry(display, tuple(sorted(sources)))
        for word, (display, sources) in merged.items()
    }


def normalize_medial_final_forms(word: str) -> str:
    """Keep a terminal glyph but normalize known final glyphs in medial positions."""
    return normalize_final_forms(word[:-1]) + word[-1:] if word else word


def window_for_record(corpus: str, position: int, distance: int, rows: int = 31, columns: int = 41) -> tuple[str, ...]:
    if position < 1 or distance < 1 or rows < 1 or columns < 1:
        raise ValueError("Position, distance, rows, and columns must be positive.")
    center_row, center_column = 12, 20
    return tuple(
        "".join(corpus[(position - 1 + (row - center_row) * distance + column - center_column) % len(corpus)]
                for column in range(columns))
        for row in range(rows)
    )


def find_occurrences(grid: tuple[str, ...], vocabulary: dict[str, VocabularyEntry], minimum_length: int = 4,
                     page: int = 0, position: int = 0, distance: int = 0) -> tuple[Occurrence, ...]:
    if not grid or not vocabulary:
        return ()
    width = len(grid[0])
    if width == 0 or any(len(row) != width for row in grid):
        raise ValueError("Grid must be non-empty and rectangular.")
    normalized_grid = tuple(normalize_final_forms(row) for row in grid)
    maximum_length = max(map(len, vocabulary))
    occurrences = []
    for row, column, direction, row_delta, column_delta in _starts_and_directions(len(grid), width):
        letters, cells = [], []
        for length in range(1, maximum_length + 1):
            target_row = row + (length - 1) * row_delta
            target_column = column + (length - 1) * column_delta
            if not (0 <= target_row < len(grid) and 0 <= target_column < width):
                break
            letters.append(normalized_grid[target_row][target_column])
            cells.append((target_row, target_column))
            word = "".join(letters)
            entry = vocabulary.get(word)
            if entry is not None and length >= minimum_length:
                occurrences.append(Occurrence(page, position, distance, row, column, direction, word,
                                              entry.display, entry.sources, tuple(cells)))
    return _with_crossings(tuple(occurrences))


def _starts_and_directions(rows: int, columns: int):
    for row in range(rows):
        for column in range(columns):
            for direction, row_delta, column_delta in DIRECTIONS:
                yield row, column, direction, row_delta, column_delta


def _with_crossings(occurrences: tuple[Occurrence, ...]) -> tuple[Occurrence, ...]:
    cell_to_indexes: dict[tuple[int, int], list[int]] = {}
    for index, occurrence in enumerate(occurrences):
        for cell in occurrence.cells:
            cell_to_indexes.setdefault(cell, []).append(index)
    crossings = [set() for _ in occurrences]
    for cell, indexes in cell_to_indexes.items():
        if len(indexes) > 1:
            for index in indexes:
                crossings[index].add(cell)
    return tuple(replace(occurrence, crossings=tuple(sorted(crossings[index])))
                 for index, occurrence in enumerate(occurrences))


def analyze(root: Path, minimum_length: int = 4) -> tuple[tuple[str, ...], tuple[Occurrence, ...], dict[str, VocabularyEntry]]:
    corpus = load_verified_corpus(root)
    vocabulary = load_reader_vocabulary(root)
    pages, all_occurrences = [], []
    for page, (position, distance) in enumerate(BITCOIN_RECORDS, start=1):
        grid = window_for_record(corpus, position, distance)
        pages.append(grid)
        all_occurrences.extend(find_occurrences(grid, vocabulary, minimum_length, page, position, distance))
    return tuple(pages), tuple(all_occurrences), vocabulary


def occurrence_row(occurrence: Occurrence) -> dict[str, str | int]:
    return {
        "page": occurrence.page, "position": occurrence.position, "distance": occurrence.distance,
        "row_base_0": occurrence.row, "column_base_0": occurrence.column,
        "direction": occurrence.direction, "direction_label": DIRECTION_LABELS[occurrence.direction],
        "horizontal": "yes" if occurrence.horizontal else "no", "word_normalized": occurrence.word,
        "word_display": occurrence.display, "length": len(occurrence.word),
        "sources": "; ".join(f"{book} {chapter}:{verse}" for book, chapter, verse in occurrence.sources),
        "overlap_cells": "; ".join(f"{row},{column}" for row, column in occurrence.crossings),
        "overlap_count": len(occurrence.crossings),
        "bitcoin_crossing_cells": "; ".join(f"{row},{column}" for row, column in occurrence.bitcoin_crossings),
        "bitcoin_crossing": "yes" if occurrence.bitcoin_crossings else "no",
        "cells": "; ".join(f"{row},{column}" for row, column in occurrence.cells),
        "gloss": GLOSSES.get(normalize_final_forms(occurrence.word), ""),
    }


def association_paths(grid: tuple[str, ...], words: set[str]) -> dict[str, tuple[tuple[int, int], ...]]:
    """Enumerate variable strides once per page, not once per vocabulary entry."""
    text = normalize_final_forms("".join(grid))
    width = len(grid[0])
    wanted = words | {w[::-1] for w in words}
    minimum = min(map(len, wanted), default=4)
    prefixes = {w[:i] for w in wanted for i in range(minimum, len(w) + 1)}
    accepted = {}
    for start in range(len(text) - minimum + 1):
        seen = set()
        for step in range(1, (len(text) - 1 - start) // (minimum - 1) + 1):
            end = start + step * (minimum - 1)
            term = text[start:end + 1:step]
            while term in prefixes:
                if term in wanted and term not in seen and term not in accepted:
                    # Only the first spelling at this start is eligible, even if rejected.
                    seen.add(term)
                    cells = tuple(divmod(k, width) for k in range(start, end + 1, step))
                    columns = [col for _, col in cells]
                    # Direction uses one-based remainders but the guard compares raw columns.
                    a, b = (columns[1] + 1) % width, (columns[2] + 1) % width
                    if cells[0][0] == cells[-1][0] or a == b or columns == sorted(columns, reverse=a > b):
                        accepted[term] = cells
                end += step
                if end >= len(text):
                    break
                term += text[end]
    return {w: accepted.get(w) or accepted[w[::-1]] for w in words if w in accepted or w[::-1] in accepted}


def write_associations(path, pages, vocabulary, minimum_length):
    words = {word for word in vocabulary if max(minimum_length, 3) <= len(word) <= 25}
    with path.open("x", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["pagina", "salto", "termino_hebreo", "glosa_orientativa", "cruza_bitcoin",
                         "paso_lineal", "coordenadas_desde_0", "ejemplo_del_vocabulario"])
        for page, grid in enumerate(pages, 1):
            matches = association_paths(grid, words)
            def crosses(cells):
                return any(c == 20 and 12 <= r <= 18 for r, c in cells)

            def order(word):
                return not crosses(matches[word]), word not in GLOSSES, -len(word), word

            for word in sorted(matches, key=order):
                cells = matches[word]
                if normalize_final_forms("".join(grid[r][c] for r, c in cells)) != word:
                    cells = cells[::-1]
                entry = vocabulary[word]
                book, chapter, verse = entry.sources[0]
                step = abs((cells[1][0] - cells[0][0]) * len(grid[0]) + cells[1][1] - cells[0][1])
                writer.writerow([page, BITCOIN_RECORDS[page - 1][1], entry.display, GLOSSES.get(word, ""),
                                 "sí" if crosses(cells) else "no", step, " → ".join(f"{r}:{c}" for r, c in cells),
                                 f"{book} {chapter}:{verse}"])


def write_reports(output: Path, pages: tuple[tuple[str, ...], ...], occurrences: tuple[Occurrence, ...],
                  vocabulary: dict[str, VocabularyEntry], minimum_length: int) -> tuple[Path, Path]:
    output.mkdir(parents=True, exist_ok=True)
    html_path, csv_path = output / "BITCOIN-palabras.html", output / "BITCOIN-palabras.csv"
    associations = output / "BITCOIN-asociaciones.csv"
    existing = [str(path) for path in (html_path, csv_path, associations) if path.exists()]
    if existing:
        raise FileExistsError("Refusing to overwrite existing report: " + ", ".join(existing))
    rows = [occurrence_row(item) for item in occurrences]
    with csv_path.open("x", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]) if rows else list(occurrence_row(_empty_occurrence())))
        writer.writeheader()
        writer.writerows(rows)
    with html_path.open("x", encoding="utf-8") as stream:
        stream.write(render_html(pages, rows, len(vocabulary), minimum_length))
    write_associations(associations, pages, vocabulary, minimum_length)
    return html_path, csv_path


def _empty_occurrence() -> Occurrence:
    return Occurrence(0, 0, 0, 0, 0, "E", "", "", (), ())


def render_html(pages: tuple[tuple[str, ...], ...], rows: list[dict[str, str | int]], vocabulary_size: int,
                minimum_length: int) -> str:
    payload = json.dumps({"pages": pages, "occurrences": rows}, ensure_ascii=False).replace("</", "<\\/")
    nonhorizontal = sum(row["horizontal"] == "no" for row in rows)
    overlaps = sum(bool(row["overlap_cells"]) for row in rows)
    bitcoin_crossings = sum(row["bitcoin_crossing"] == "yes" for row in rows)
    return f'''<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BITCOIN · concordancia local</title><style>
:root{{--ink:#18263a;--paper:#f4efe4;--blue:#076678;--gold:#bd8b17;--rule:#d5c9ae;--muted:#66707d}}*{{box-sizing:border-box}}body{{margin:0;background:var(--paper);color:var(--ink);font-family:Georgia,serif}}header{{background:var(--ink);color:#f9f2e0;padding:3.5rem max(1.25rem,calc((100vw - 1120px)/2));border-bottom:7px solid var(--gold)}}h1{{font-size:clamp(2.2rem,7vw,5rem);margin:0;letter-spacing:.03em}}header p{{max-width:820px;line-height:1.6;font-size:1.05rem}}main{{max-width:1120px;margin:auto;padding:2rem 1.25rem 5rem}}.metrics{{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1px;background:var(--rule);border:1px solid var(--rule)}}.metrics div{{background:#fffaf0;padding:1rem}}.metrics b{{display:block;color:var(--blue);font-size:1.6rem}}section{{margin-top:2.4rem}}h2{{font-size:1.65rem;border-bottom:2px solid var(--gold);padding-bottom:.4rem}}.caveat{{border-left:5px solid var(--gold);background:#fff8e9;padding:1rem 1.2rem;line-height:1.5}}.pages button{{font:inherit;border:1px solid var(--rule);background:#fffaf0;padding:.5rem .7rem;margin:.2rem;cursor:pointer}}.pages button.active{{background:var(--blue);color:white}}.grid{{display:grid;grid-template-columns:repeat(41,minmax(0,1fr));font-family:"Noto Serif Hebrew",serif;direction:ltr;background:#fffdf7;border:1px solid var(--rule);padding:.7rem;overflow:auto;min-width:640px}}.cell{{text-align:center;padding:.08rem 0;font-size:.93rem}}.cell.hit{{background:#ffe49b;color:#4b3000;font-weight:bold;outline:1px solid #d69b00}}.cell.selected{{background:#ef8a30;color:#fff;outline:2px solid #9a3e08}}.controls{{display:flex;flex-wrap:wrap;gap:.8rem;align-items:center}}input,select{{font:inherit;padding:.45rem;border:1px solid var(--rule);background:#fffdf7}}table{{width:100%;border-collapse:collapse;font-size:.9rem;background:#fffdf7}}th{{text-align:left;background:#e3eee9;color:#163c40}}td,th{{border-bottom:1px solid var(--rule);padding:.5rem;vertical-align:top}}tr{{cursor:pointer}}tr:hover{{background:#fff0bf}}.tag{{font:12px sans-serif;background:#d9ece8;color:#09535c;border-radius:99px;padding:.15rem .4rem;white-space:nowrap}}.small{{color:var(--muted);font-size:.9rem}}@media(max-width:650px){{.metrics{{grid-template-columns:repeat(2,1fr)}}table{{font-size:.78rem}}}}
</style></head><body><header><p>CONCORDANCIA LOCAL · 11 MATRICES</p><h1>BITCOIN<br>PALABRAS</h1><p>Exploración reproducible de coincidencias ortogonales y diagonales con un vocabulario local. No interpreta significados ni reproduce una búsqueda secundaria histórica.</p></header><main>
<div class="metrics"><div><b>{len(pages)}</b>páginas</div><div><b>{len(rows)}</b>ocurrencias</div><div><b>{nonhorizontal}</b>no horizontales</div><div><b>{overlaps}</b>solapamientos</div><div><b>{bitcoin_crossings}</b>cruzan BITCOIN</div></div>
<style>
#grid-wrap {{overflow:auto}}
.cell.axis {{background:#173b54; color:white; outline:1px solid #173b54}}
.cell.selected {{background:#ccece4; color:#053d3c; outline:2px solid #17665b}}
.cell.axis.selected {{background:#8b381c; color:white; outline:2px solid #8b381c}}
.source {{max-width:32ch; max-height:5em; overflow:auto}}
#rows button {{font:inherit; color:#07576a; background:transparent; border:0; padding:0; cursor:pointer; text-decoration:underline}}
</style>
<section><h2>Cómo leerlo</h2>
<p class="caveat">Se comparan secuencias de {minimum_length} letras o más en ocho direcciones rectas, sin saltos ni paso de un borde a otro.
La columna azul es BITCOIN (filas 12 a 18, columna 20). Las coordenadas empiezan en 0.
El amarillo indica candidatos, el verde la palabra elegida y el marrón su cruce con BITCOIN.
«Solapamiento» indica celdas compartidas con otras palabras, no necesariamente con BITCOIN.
Las coincidencias no prueban intención ni significado estadístico. La subbúsqueda de la aplicación permite saltos variables y puede dar otros resultados.</p>
<p class="small">{vocabulary_size} formas normalizadas del lector L1H.TXT–L5H.TXT. Las referencias muestran dónde se documenta una palabra en ese vocabulario, no el origen de la fila. Incluye algunas traducciones orientativas.</p></section>
<section id="matrix"><h2>Matriz</h2><div id="pages" class="pages"></div><p id="caption"></p>
<div id="grid-wrap"><div id="grid" class="grid" aria-label="Matriz de letras"></div></div></section>
<section><h2>Índice de candidatos</h2><div class="controls"><label>Buscar <input id="query" placeholder="Ej.: dinero, Israel, סיני"></label><label>Dirección <select id="direction"><option value="">todas</option><option value="horizontal">horizontal</option><option value="nonhorizontal">no horizontal</option>{''.join(f'<option value="{key}">{label}</option>' for key, label in DIRECTION_LABELS.items())}</select></label><label><input id="overlap" type="checkbox"> solo solapamientos</label><label><input id="bitcoin" type="checkbox"> solo cruza BITCOIN</label></div><p id="count" class="small"></p><div style="overflow:auto"><table><thead><tr><th>Página</th><th>Palabra</th><th>Dirección</th><th>Inicio</th><th>Solap.</th><th>BITCOIN</th><th>Vocabulario</th></tr></thead><tbody id="rows"></tbody></table></div></section>
</main><script type="application/json" id="data">{payload}</script><script>
const get = id => document.getElementById(id);
const data = JSON.parse(get('data').textContent);
let page = 1, selected = null, limit = 100;
const more = document.createElement('button');
more.textContent = 'Mostrar 100 más';
get('rows').closest('table').after(more);
more.onclick = () => {{ limit += 100; render(); }};

function filtered() {{
  const q = get('query').value.trim().toLowerCase(), d = get('direction').value;
  const overlap = get('overlap').checked, bitcoin = get('bitcoin').checked;
  return data.occurrences.filter(o => {{
    const text = [o.word_display, o.word_normalized, o.sources, o.gloss].join(' ').toLowerCase();
    const direction = d === 'horizontal' ? o.horizontal === 'yes' :
      d === 'nonhorizontal' ? o.horizontal === 'no' : !d || o.direction === d;
    return direction && (!q || text.includes(q)) && (!overlap || o.overlap_count > 0) &&
      (!bitcoin || o.bitcoin_crossing === 'yes');
  }});
}}

function drawGrid(visible) {{
  const hits = new Set(visible.filter(o => o.page === page).flatMap(o => o.cells.split('; ')));
  const focused = new Set(selected?.cells.split('; '));
  const grid = get('grid');
  grid.replaceChildren();
  data.pages[page - 1].forEach((line, r) => [...line].forEach((ch, c) => {{
    const cell = document.createElement('span'), key = r + ',' + c;
    cell.className = 'cell';
    cell.classList.toggle('hit', hits.has(key));
    cell.classList.toggle('axis', c === 20 && r >= 12 && r <= 18);
    cell.classList.toggle('selected', focused.has(key));
    cell.textContent = ch;
    cell.title = key;
    grid.append(cell);
  }}));
  const o = data.occurrences.find(o => o.page === page);
  const info = o ? ' · posición ' + o.position + ' · salto ' + o.distance : '';
  get('caption').textContent = 'Página ' + page + info +
    (selected ? ' · ' + selected.word_display + ' · ' + selected.cells : '');
  get('pages').querySelectorAll('button').forEach(b => b.classList.toggle('active', +b.dataset.page === page));
}}

function render() {{
  const visible = filtered();
  drawGrid(visible);
  get('rows').replaceChildren();
  visible.slice(0, limit).forEach(o => {{
    const row = get('rows').insertRow();
    row.insertCell().textContent = o.page;
    const button = document.createElement('button');
    button.textContent = o.word_display + (o.gloss ? ' · ' + o.gloss : '');
    row.insertCell().append(button);
    row.insertCell().textContent = o.direction_label + ' (' + o.direction + ')';
    row.insertCell().textContent = o.row_base_0 + ',' + o.column_base_0;
    row.insertCell().textContent = o.overlap_count;
    row.insertCell().textContent = o.bitcoin_crossing === 'yes' ? 'sí' : '—';
    const source = document.createElement('div');
    source.className = 'source';
    source.textContent = o.sources;
    row.insertCell().append(source);
    row.onclick = () => {{
      page = o.page; selected = o;
      drawGrid(visible);
      get('matrix').scrollIntoView();
    }};
  }});
  get('count').textContent = visible.length + ' candidatos en las 11 páginas · mostrando ' + Math.min(limit, visible.length);
  more.hidden = limit >= visible.length;
}}
data.pages.forEach((_, i) => {{
  const b = document.createElement('button');
  b.textContent = 'Página ' + (i + 1);
  b.dataset.page = i + 1;
  b.onclick = () => {{page = i + 1; selected = null; drawGrid(filtered())}};
  get('pages').append(b);
}});
['query','direction','overlap','bitcoin'].forEach(id => get(id).addEventListener(id === 'query' ? 'input' : 'change', () => {{
  selected = null;
  limit = 100;
  page = filtered()[0]?.page ?? page;
  render();
}}));
render();
</script></body></html>'''


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--output", type=Path, required=True, help="Directory for adjacent HTML/CSV and variable-stride CSV; no overwriting")
    parser.add_argument("--minimum-length", type=int, default=4, help="Minimum letters (default 4, at least 3 for variable strides)")
    args = parser.parse_args()
    if args.minimum_length < 2:
        parser.error("--minimum-length must be at least 2")
    pages, occurrences, vocabulary = analyze(args.root, args.minimum_length)
    html_path, csv_path = write_reports(args.output, pages, occurrences, vocabulary, args.minimum_length)
    horizontal = sum(item.horizontal for item in occurrences)
    nonhorizontal = len(occurrences) - horizontal
    crossing = [item for item in occurrences if item.crossings]
    print(f"pages={len(pages)} vocabulary={len(vocabulary)} occurrences={len(occurrences)} horizontal={horizontal} nonhorizontal={nonhorizontal} crossings={len(crossing)}")
    for item in sorted((item for item in occurrences if not item.horizontal), key=lambda value: (-len(value.word), -len(value.crossings), value.page))[:8]:
        print(f"nonhorizontal page={item.page} {item.direction} at={item.row},{item.column} word={item.display} crossings={len(item.crossings)}")
    for item in sorted(crossing, key=lambda value: (-len(value.crossings), -len(value.word), value.page))[:8]:
        print(f"crossing page={item.page} {item.direction} at={item.row},{item.column} word={item.display} crossings={len(item.crossings)}")
    print(f"html={html_path}\ncsv={csv_path}\nassociations={args.output / 'BITCOIN-asociaciones.csv'}")


if __name__ == "__main__":
    main()
