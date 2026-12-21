"""Public Unicode edition. No dependency on installed RTF files or their font."""
from functools import lru_cache
from hashlib import sha256

from .discovery_glossary import EDITORIAL_GLOSSES
from .reader_glosses import display_form, supplements
from .resources import get_catalog

HELP = {
    "help-00": (
        "En Explorar, elige un ejemplo o escribe una palabra y pulsa Buscar. Cada resultado abre una hoja.",
        "El color de cada palabra aparece junto a su nombre en Palabras de esta hoja. Marca o desmarca una fila para seguir sus letras.",
        "Vista 3D muestra las hojas superpuestas. Elige una hoja y pulsa Vista en plano para verla de frente.",
        "Una coincidencia de letras no es una predicción ni una prueba de relación entre hechos.",
    ),
    "help-01": (
        "Elige el idioma de entrada, la dirección y el intervalo de saltos. El salto es la distancia entre dos letras consecutivas del término en el texto.",
        "Pulsa Buscar. Con Anterior y Siguiente puedes recorrer las matrices halladas. Una búsqueda parcial no representa todas las coincidencias posibles.",
        "La transcripción de caracteres latinos no es una traducción. Para buscar una palabra hebrea exacta, selecciona Hebreo.",
    ),
    "help-02": (
        "En Explorar, usa el filtro del Diccionario y selecciona una coincidencia para verla en la matriz. Para buscar en las demás hojas, usa Buscar en matrices.",
        "En Vista 3D, escribe el término y pulsa Añadir. Las marcas anteriores se conservan. Cruzan limita los recorridos del diccionario a los que comparten una celda con la palabra principal.",
        "Dos recorridos pueden aparecer en la misma hoja sin cruzarse. En la matriz plana, las celdas compartidas muestran los colores de ambas palabras.",
    ),
    "help-03": (
        "En Vista 3D, pulsa Ver fechas. La lista automática examina la hoja elegida o todas las hojas entre 1900 y 2100, con letras contiguas en ocho direcciones.",
        "Fechas completas reúne día, mes y año hebreos. Solo años muestra coincidencias sin día ni mes. Elige una fila para marcar sus letras.",
        "Para una consulta concreta, pulsa Buscar día o intervalo. Puedes indicar hasta 366 días y elegir si la fecha comienza después de la puesta del sol.",
    ),
    "help-04": (
        "En Explorar, abre la hoja que deseas conservar. Guardar JSON descarga sus datos. Imprimir abre el diálogo del navegador, donde también puedes elegir guardar en PDF si está disponible.",
        "El historial es local a este navegador. Una copia descargada no publica tu consulta.",
    ),
    "help-05": (
        "En Léxico, elige la inicial de la expresión en español. Cada fila muestra la lectura orientativa y la forma hebrea correspondiente, de derecha a izquierda.",
        "Las lecturas proceden del glosario de la versión web. No es el diccionario completo del programa de escritorio. Una palabra puede tener varios sentidos según el contexto.",
    ),
}

_ACCENTS = str.maketrans("áéíóúü", "aeiouu")


def _sort_key(text: str) -> str:
    return text.lstrip("¿¡ ").casefold().translate(_ACCENTS)


def _document(item: dict, rows: list[tuple[str, str]]) -> dict:
    empty = not rows
    if empty:
        rows = [(f"No hay entradas para {item['title']} en el glosario web.", "")]
    paragraphs = []
    for label, word in rows:
        runs = [{"kind": "plain", "text": label}]
        if word:
            runs.append({"kind": "plain", "lang": "he", "text": word})
        paragraphs.append({"runs": runs})
    raw = "\n".join("\t".join(row).rstrip() for row in rows).encode("utf-8")
    return {
        "status": "complete", "edition": "web", "id": item["id"], "kind": item["kind"],
        "title": item["title"], "noEntries": empty, "paragraphs": paragraphs,
        "source": {"filename": item["id"] + ".txt", "sha256": sha256(raw).hexdigest(), "bytes": len(raw)},
        "extraction": {"format": "web-text-v1", "codePage": 65001, "fontMode": "unicode"},
        "warnings": [],
    }


@lru_cache(maxsize=1)
def web_resources() -> tuple[dict, dict]:
    """Build all 33 entries once, from web copy and the existing matrix glossary."""
    catalog = get_catalog()
    groups = {item["title"]: [] for item in catalog["lexicon"]}
    for word, label in {**supplements(), **EDITORIAL_GLOSSES}.items():
        groups[_sort_key(label)[0].upper()].append((label, display_form(word)))
    documents = {}
    for item in catalog["lexicon"] + catalog["help"]:
        if item["kind"] == "help":
            rows = [(line, "") for line in HELP[item["id"]]]
        else:
            rows = sorted(groups[item["title"]], key=lambda row: _sort_key(row[0]))
        doc = _document(item, rows)
        documents[item["id"]] = doc
        item.update(doc["source"], noEntries=doc["noEntries"])
    return {**catalog, "edition": "web"}, documents
