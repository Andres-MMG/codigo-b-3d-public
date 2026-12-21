"""Read the exact local installation backup, not general user-supplied archives."""
from hashlib import sha256
from pathlib import Path

PACKED_LENGTH = 164099
PACKED_SHA256 = "9b755229fc0e4694b7b71a9ca7671becf0c0646dfe82698518292493ccb77f54"


def read_packed_corpus(path: Path) -> bytes:
    with path.open("rb") as stream:
        data = stream.read(PACKED_LENGTH + 1)
    if len(data) != PACKED_LENGTH or sha256(data).hexdigest() != PACKED_SHA256:
        raise ValueError("El archivo comprimido de instalación no coincide con su SHA-256.")

    # The pinned SZDD stream uses a 4 KiB circular history and low-bit-first
    # flags. Back references may overlap the bytes currently being emitted.
    history = bytearray(b" " * 4096)
    cursor = 4096 - 16
    result = bytearray()
    expected = int.from_bytes(data[10:14], "little")
    source = iter(data[14:])
    try:
        while len(result) < expected:
            flags = next(source)
            for bit in range(8):
                if len(result) == expected:
                    break
                if flags & (1 << bit):
                    history[cursor] = next(source)
                    offset, length = cursor, 1
                else:
                    low, high = next(source), next(source)
                    offset = low | ((high & 0xf0) << 4)
                    length = (high & 15) + 3
                for i in range(length):
                    history[cursor] = history[(offset + i) % 4096]
                    result.append(history[cursor])
                    cursor = (cursor + 1) % 4096
    except StopIteration as error:
        raise ValueError("Copia de instalación incompleta.") from error
    return bytes(result)
