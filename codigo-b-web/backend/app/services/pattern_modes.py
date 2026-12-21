from .transliteration import HEBREW_FINAL_MAP

HEBREW_ALPHABET = "אבגדהוזחטיכלמנןסעפצקרשת"


def transform_pattern(pattern_raw: str, mode: str) -> str:
    if mode not in {"standard", "atbash", "next", "previous"}:
        raise ValueError("Unknown primary transformation")
    output = []
    for char in pattern_raw.translate(HEBREW_FINAL_MAP):
        index = HEBREW_ALPHABET.find(char)
        if index >= 0:
            if mode == "atbash":
                char = HEBREW_ALPHABET[-index - 1]
            elif mode == "next":
                char = HEBREW_ALPHABET[(index + 1) % len(HEBREW_ALPHABET)]
            elif mode == "previous":
                char = HEBREW_ALPHABET[(index - 1) % len(HEBREW_ALPHABET)]
        output.append(char)
    return "".join(output)
