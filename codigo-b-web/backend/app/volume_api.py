"""Input conversion, deterministic controls and bounded windows for the ELS-3D lab."""
from datetime import date
from random import Random
from typing import Annotated

from pydantic import BaseModel, Field

from .services.transliteration import prepare_primary_input, HEBREW_FINAL_MAP
from .services.volume import scan_volume

Dimension = Annotated[int, Field(strict=True, ge=2, le=160)]
Coordinate = Annotated[int, Field(strict=True, ge=0, le=76214)]
Component = Annotated[int, Field(strict=True, ge=-76214, le=76214)]
Term = Annotated[str, Field(min_length=1, max_length=80)]
WINDOW = 13
SEED = 1729


class VolumeRequest(BaseModel):
    terms: list[Term] = Field(min_length=1, max_length=4)
    width: Dimension
    height: Dimension
    minimum: int = Field(default=1, ge=1, le=10000, strict=True)
    maximum: int = Field(default=9000, ge=1, le=10000, strict=True)
    vector: tuple[Component, Component, Component] | None = None
    trials: int = Field(default=0, ge=0, le=9, strict=True)


class Origin(BaseModel):
    x: Coordinate
    y: Coordinate
    z: Coordinate


class LayerRequest(BaseModel):
    width: Dimension
    height: Dimension
    layers: list[Origin] = Field(min_length=1, max_length=17)


def pattern_for(value: str) -> str:
    value = value.strip()
    if "-" in value or (value.isascii() and value.isdigit() and len(value) == 8):
        try:
            day = date.fromisoformat(value)
            if value not in (day.isoformat(), day.isoformat().replace("-", "")):
                raise ValueError
        except ValueError:
            raise ValueError("Fecha inválida. Use AAAA-MM-DD o AAAAMMDD.") from None
        # An explicit reversible lab code, not a historical Hebrew calendar conversion.
        return "".join("אבגדהוזחטי"[int(d)] for d in value if d != "-")
    if "0" in value:
        raise ValueError("El modo latino omite el cero. Para fechas use AAAA-MM-DD.")
    language = "hebrew" if any("א" <= letter <= "ת" for letter in value) else "latin"
    return prepare_primary_input(value, language, "standard").search_pattern.translate(HEBREW_FINAL_MAP)


def experiment(query: VolumeRequest, text: str) -> dict:
    patterns = [pattern_for(value) for value in query.terms]
    if len(patterns) != len(set(patterns)):
        raise ValueError("Dos entradas generan el mismo patrón. Use términos diferentes.")
    if query.minimum > query.maximum:
        raise ValueError("El salto mínimo no puede superar al máximo.")
    area = query.width * query.height
    if query.vector:
        x, y, z = query.vector
        if not x + y * query.width + z * area:
            raise ValueError("El vector debe producir un salto distinto de cero.")

    def scan(source: str):
        return scan_volume(source, patterns, query.width, query.height,
                           query.minimum, query.maximum, query.vector)

    observed = scan(text)
    control = None
    if query.trials and not observed["partial"]:
        rng = Random(SEED)
        values = []
        for _ in range(query.trials):
            shuffled = list(text)
            rng.shuffle(shuffled)
            other = scan("".join(shuffled))
            if other["partial"]:
                break
            values.append(other["crossings"])
        if len(values) == query.trials:
            exceed = sum(value >= observed["crossings"] for value in values)
            control = {"seed": SEED, "crossings": values,
                       "tail": (exceed + 1) / (len(values) + 1)}
    paths = observed["paths"]
    for path in paths:
        path["letters"] = "".join(text[p - 1] for p in path["positions"])
    return {**observed, "patterns": patterns, "control": control, "length": len(text),
            "empty": -len(text) % area, "layers": (len(text) + area - 1) // area}


def layer_windows(query: LayerRequest, raw_text: str) -> list[dict]:
    width, height = query.width, query.height
    area = width * height
    output = []
    for origin in query.layers:
        if origin.z * area >= len(raw_text) or origin.x >= width or origin.y >= height:
            raise ValueError("La ventana solicitada está fuera del volumen.")
        rows = []
        for y in range(origin.y, origin.y + WINDOW):
            offset = origin.z * area + width * y + origin.x
            line = raw_text[offset:offset + min(WINDOW, width - origin.x)] if y < height else ""
            rows.append(line.ljust(WINDOW))
        output.append({"x": origin.x, "y": origin.y, "z": origin.z, "rows": rows})
    return output
