from dataclasses import dataclass
import unicodedata

HEBREW_FINAL_MAP = str.maketrans("ךםןףץ", "כמנפצ")
LATIN_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZÑ"
ACCENTS = str.maketrans({letter: base for letters, base in (
    ("ÁÂÀ", "A"), ("ÉËÊÈ", "E"), ("ÍÏÎÌ", "I"),
    ("ÓÖÔÒ", "O"), ("ÚÜÛÙ", "U"),
) for letter in letters})
LITERAL_MAP = dict(zip("ABGDEHIYJLQRTZ123456789OUVW", "אבגדאהייחלקרתזאבגדהוזחטוווו"))
CONTEXTUAL_MAP = {"C": "ץצ", "F": "ףפ", "P": "ףפ", "K": "ךכ", "M": "םמ", "N": "ןנ"}


def normalize_hebrew(value: str) -> str:
    """Reader/corpus compatibility helper; primary preparation is stricter."""
    decomp = unicodedata.normalize("NFKD", value)
    return "".join(ch for ch in decomp if "א" <= ch <= "ת").translate(HEBREW_FINAL_MAP)


def filter_latin_field(value: str) -> str:
    """Recovered finite E-mode filter, separate from the frozen caller."""
    upper = value.upper().translate(ACCENTS)
    return "".join(ch for ch in upper if ch in LATIN_LETTERS + "123456789 ")


def normalize_latin(value: str) -> str:
    return filter_latin_field(value).replace(" ", "")


def latin_fragments(source: str) -> list[str]:
    fragments = []
    for index, char in enumerate(source):
        following = source[index + 1:index + 2]
        preceding = source[index - 1:index] if index else ""
        if char in CONTEXTUAL_MAP:
            emission = CONTEXTUAL_MAP[char][0 if index == len(source) - 1 or following == " " else 1]
        elif char == "S":
            emission = "ש" if following == "H" else "ס"
        elif char == "H" and preceding == "S":
            emission = ""
        elif char == "Ñ":
            emission = "ינ"
        elif char == "X":
            emission = "סכ"
        elif char == " ":
            emission = " "
        else:
            emission = LITERAL_MAP.get(char, "")
        fragments.append(emission)
    return fragments


def transcribe_latin(source: str) -> str:
    """Prepend emissions, preserving the original-position context."""
    return "".join(reversed(latin_fragments(source)))


@dataclass(frozen=True)
class PreparedInput:
    display_pattern: str
    logical_display: str
    transformed_pattern: str
    search_pattern: str


def get_base_patterns(pattern: str, language: str) -> list[str]:
    source = pattern.strip(" ")
    if language == "latin":
        accented = "".join(chr(unit) for unit in ACCENTS)
        allowed = LATIN_LETTERS + LATIN_LETTERS.lower() + accented + accented.lower() + "0123456789 "
        if any(ch not in allowed for ch in source):
            raise ValueError("La entrada latina contiene caracteres fuera del dominio ordinario admitido.")
        source = source.upper().translate(ACCENTS)
        if any(ch not in LATIN_LETTERS + "0123456789 " for ch in source):
            raise ValueError("La entrada latina admite A–Z, Ñ, dígitos y espacios; no admite otros signos.")
        display = transcribe_latin(source).strip(" ")
    elif language == "hebrew":
        if any(not ("א" <= ch <= "ת" or ch == " ") for ch in source):
            raise ValueError("La entrada hebrea admite consonantes, formas finales y espacios, sin marcas.")
        display = source
    else:
        raise ValueError("Unknown input language")
    return [display] if display else []


def prepare_primary_input(pattern: str, language: str, mode: str) -> PreparedInput:
    from .pattern_modes import transform_pattern

    bases = get_base_patterns(pattern, language)
    display = bases[0] if bases else ""
    transformed = transform_pattern(display, mode)
    searched = transformed.replace(" ", "")
    if not 3 <= len(searched) <= 25:
        raise ValueError("El patrón procesado debe tener entre 3 y 25 letras; no se trunca la entrada.")
    logical = ("".join(latin_fragments(pattern.strip(" ").upper().translate(ACCENTS)))
               if language == "latin" else display)
    return PreparedInput(display, logical, transformed, searched)
