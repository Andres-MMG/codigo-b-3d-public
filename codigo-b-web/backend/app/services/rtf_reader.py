"""Bounded, inert text extraction for the supplied RTF subset; never an RTF renderer."""

from dataclasses import dataclass, replace
import re

MAX_SOURCE_BYTES = 256 * 1024
MAX_OUTPUT_CHARS = 128 * 1024
MAX_DEPTH = 32
MAX_PARAGRAPHS = 10000
CONTROL = re.compile(r"([A-Za-z]{1,32})(-?\d{1,10})? ?")
SKIP_DESTINATIONS = {
    "colortbl", "stylesheet", "rsidtbl", "generator", "info", "pict", "object",
    "objdata", "field", "fldinst", "fldrslt", "header", "footer", "annotation",
    "footnote", "listtable", "listoverridetable", "pn", "pntxta", "pntxtb",
}
# Explicitly inspected formatting controls; unknown body constructs fail closed.
FORMATTING_CONTROLS = set("""
stshfdbch stshfloch stshfhich stshfbi deflang deflangfe margl margr margt margb
widowctrl ftnbj aenddoc hyphhotz noxlattoyen expshrtn noultrlspc dntblnsbdb
nospaceforul horzdoc dghspace dgvspace dghorigin dgvorigin dghshow dgvshow
viewkind viewscale nolnhtadjtbl rsidroot fet sectd linex sectdefaultcl sftnbj
pnucrm pnucltr plain pard ql li ri faauto adjustright rin lin itap widctlpar
aspalpha aspnum lang langfe langnp langfenp af loch hich dbch cgrid cf fs b i ul
insrsid charrsid pararsid rsid tx nowidctlpar hyphcaps fi froman fswiss fmodern
fcharset fprq paperw paperh deftab formshade dgmargin jexpand pgbrdrhead pgbrdrfoot
splytwnine ftnlytwnine htmautsp useltbaln alntblind lytcalctblwd lyttblrtgr lnbrkrule
nobrkwrptbl snaptogridincell allowfieldendsel wrppunct asianbrkrule headery footery
colsx endnhere sectlinegrid jcompress trbrdrt trbrdrl trbrdrb trbrdrr trbrdrh trbrdrv
trcbpat trcfpat brdrs brdrw
""".split())


class RtfParseError(ValueError):
    pass


@dataclass
class GroupState:
    font: int = 0
    unicode_fallback: int = 1
    hidden: bool = False
    destination: str | None = None
    starred: bool = False


class RtfTextReader:
    def __init__(self, raw: bytes):
        if len(raw) > MAX_SOURCE_BYTES or not raw.startswith(b"{\\rtf1"):
            raise RtfParseError("RTF ausente, inválido o demasiado grande.")
        self.source = raw.decode("latin1")
        self.state = GroupState()
        self.stack: list[GroupState] = []
        self.fonts = {0: "Default"}
        self.font_buffers: dict[int, str] = {}
        self.paragraphs: list[dict] = []
        self.runs: list[dict] = []
        self.output_count = 0
        self.fallback_remaining = 0
        self.default_font = 0
        self.closed = False
        self.omitted: set[str] = set()

    def read(self) -> dict:
        index = 0
        while index < len(self.source):
            char = self.source[index]
            if self.closed and not char.isspace():
                raise RtfParseError("Contenido adicional después del grupo RTF.")
            if self.closed:
                index += 1
                continue
            if char in "{}":
                self._group(char)
                index += 1
            elif char == "\\":
                index = self._escape(index + 1)
            else:
                if char not in "\r\n":
                    self._emit(self._decode_byte(char))
                index += 1
        if self.stack or not self.closed or self.fallback_remaining:
            raise RtfParseError("RTF truncado: grupos o reemplazo Unicode incompletos.")
        if self.runs:
            self._paragraph()
        return {
            "paragraphs": self.paragraphs,
            "warnings": [
                "Se conserva texto y orden de origen; se omiten formato, metadatos y destinos no textuales.",
                *(["Destinos omitidos sin interpretación: " + ", ".join(sorted(self.omitted))] if self.omitted else []),
            ],
        }

    def _group(self, char: str):
        if self.fallback_remaining:
            raise RtfParseError("Reemplazo Unicode incompleto antes de un grupo.")
        if char == "{":
            if self.closed or len(self.stack) >= MAX_DEPTH:
                raise RtfParseError("Profundidad RTF no admitida.")
            self.stack.append(replace(self.state))
            self.state = replace(self.state)
        else:
            if not self.stack:
                raise RtfParseError("Cierre de grupo RTF inesperado.")
            if self.state.destination == "fonttbl" and self.stack[-1].destination != "fonttbl":
                if any(buffer.strip() for buffer in self.font_buffers.values()):
                    raise RtfParseError("Definición de fuente RTF incompleta.")
            self.state = self.stack.pop()
            self.closed = not self.stack

    @staticmethod
    def _decode_byte(char: str) -> str:
        try:
            decoded = char.encode("latin1").decode("cp1252", errors="strict")
        except UnicodeError as error:
            raise RtfParseError("Byte de texto CP1252 no válido.") from error
        if ord(decoded) < 32 and decoded != "\t":
            raise RtfParseError("Carácter de control no permitido en el texto.")
        return decoded

    def _emit(self, text: str, *, unicode_value: bool = False):
        if self.fallback_remaining and not unicode_value:
            self.fallback_remaining -= 1
            return
        if self.state.hidden or self.state.destination == "skip":
            return
        if any((ord(char) < 32 and char not in "\t\n") or ord(char) == 127 for char in text):
            raise RtfParseError("Carácter de control no permitido en el texto.")
        if self.state.destination == "fonttbl":
            buffer = self.font_buffers.get(self.state.font, "") + text
            if ";" in buffer:
                name, remainder = buffer.split(";", 1)
                self.fonts[self.state.font] = name.strip()
                buffer = remainder
            self.font_buffers[self.state.font] = buffer
            return
        if self.state.font not in self.fonts:
            raise RtfParseError("El texto usa una fuente no definida.")
        kind = "legacy-font" if self.fonts[self.state.font] == "Web Hebrew AD" else "plain"
        if kind == "legacy-font" and any(ord(char) > 127 and not 0xE0 <= ord(char) <= 0xFA for char in text):
            raise RtfParseError("Glifo de tipografía hebrea original no reconocido.")
        self.output_count += len(text)
        if self.output_count > MAX_OUTPUT_CHARS:
            raise RtfParseError("El texto extraído excede el límite; no se devuelve contenido parcial.")
        if self.runs and self.runs[-1]["kind"] == kind:
            self.runs[-1]["text"] += text
        else:
            self.runs.append({"kind": kind, "text": text})

    def _paragraph(self):
        if self.state.destination or self.state.hidden:
            return
        if len(self.paragraphs) >= MAX_PARAGRAPHS:
            raise RtfParseError("El documento excede el límite de párrafos.")
        self.paragraphs.append({"runs": self.runs})
        self.runs = []

    def _escape(self, index: int) -> int:
        if index >= len(self.source):
            raise RtfParseError("Escape RTF truncado.")
        symbol = self.source[index]
        if symbol == "'":
            digits = self.source[index + 1:index + 3]
            if len(digits) != 2 or not re.fullmatch("[0-9a-fA-F]{2}", digits):
                raise RtfParseError("Escape hexadecimal RTF inválido.")
            self._emit(self._decode_byte(chr(int(digits, 16))))
            return index + 3
        if symbol in "\\{}":
            self._emit(symbol)
            return index + 1
        if symbol == "*":
            self.state.starred = True
            return index + 1
        if symbol in "~-_":
            self._emit({"~": "\u00a0", "-": "\u00ad", "_": "\u2011"}[symbol])
            return index + 1
        match = CONTROL.match(self.source, index)
        if not match:
            raise RtfParseError("Control RTF no admitido.")
        word, number = match.groups()
        value = int(number) if number is not None else None
        self._control(word, value)
        return match.end()

    def _control(self, word: str, value: int | None):
        if word == "bin":
            raise RtfParseError("Los datos binarios RTF no están admitidos.")
        if self.state.starred or word in SKIP_DESTINATIONS:
            self.state.destination = "skip"
            self.state.starred = False
            self.omitted.add(word)
            return
        if self.state.destination == "skip":
            return
        if word == "fonttbl":
            self.state.destination = "fonttbl"
        elif word == "f" and value is not None:
            self.state.font = value
        elif self.state.destination == "fonttbl":
            return
        elif word == "rtf":
            if value != 1:
                raise RtfParseError("Versión RTF no admitida.")
        elif word == "ansicpg":
            if value != 1252:
                raise RtfParseError("Solo se admite el texto CP1252 verificado.")
        elif word == "ansi":
            pass
        elif word == "deff" and value is not None:
            self.default_font = value
            self.state.font = value
        elif word == "uc" and value is not None and 0 <= value <= 8:
            self.state.unicode_fallback = value
        elif word == "u" and value is not None and -32768 <= value <= 32767:
            codepoint = value % 65536
            if self.fallback_remaining or 0xD800 <= codepoint <= 0xDFFF:
                raise RtfParseError("Secuencia Unicode RTF no admitida.")
            self._emit(chr(codepoint), unicode_value=True)
            self.fallback_remaining = self.state.unicode_fallback
        elif word == "par":
            self._paragraph()
        elif word in {"tab", "line"}:
            self._emit("\t" if word == "tab" else "\n")
        elif word == "v":
            self.state.hidden = value != 0
            self.omitted.add("hidden-text")
        elif word == "plain":
            self.state.font = self.default_font
            self.state.hidden = False
        elif word not in FORMATTING_CONTROLS:
            raise RtfParseError(f"Control de texto RTF no admitido: {word}.")


def parse_rtf(raw: bytes) -> dict:
    return RtfTextReader(raw).read()
