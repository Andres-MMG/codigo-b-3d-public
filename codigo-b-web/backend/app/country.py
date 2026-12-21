"""Build the DB-IP Lite range index once in CI. Visitors' IPs never leave the process for lookup."""
import csv
import gzip
import ipaddress
import mmap
from pathlib import Path
import sys

INDEX = Path(__file__).with_name("countries.bin")
WIDTH = 35  # family byte + start, end (16 bytes each) + ISO code


def key(address):
    return bytes([address.version]) + int(address).to_bytes(16, "big")


def build_index(source, target):
    previous = b""
    for first, last, code in csv.reader(source):
        start = key(ipaddress.ip_address(first))
        end = key(ipaddress.ip_address(last))
        if not (previous < start <= end and start[0] == end[0] and
                len(code) == 2 and code.isascii() and code.isalpha() and code.isupper()):
            raise ValueError("Invalid or unordered country dataset")
        target.write(start + end[1:] + code.encode("ascii"))
        previous = end


def country_for(address: str, path: Path = INDEX) -> str:
    try:
        ip = ipaddress.ip_address(address)
        ip = getattr(ip, "ipv4_mapped", None) or ip
        if not ip.is_global or ip.is_multicast:
            return "ZZ"
        needle = key(ip)
        with path.open("rb") as stream, mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as data:
            low, high = 0, len(data) // WIDTH
            while low < high:
                mid = (high + low) // 2
                at = mid * WIDTH
                if data[at:at + 17] > needle:
                    high = mid
                else:
                    low = mid + 1
            if low:
                at = (low - 1) * WIDTH
                if data[at] == ip.version and needle[1:] <= data[at+17:at+33]:
                    return data[at+33:at+35].decode("ascii")
    except (OSError, ValueError):
        pass
    return "ZZ"


if __name__ == "__main__":
    with gzip.open(sys.argv[1], "rt", encoding="ascii") as source, open(sys.argv[2], "wb") as target:
        build_index(source, target)
        if target.tell() < 100000 * WIDTH:
            raise ValueError("Incomplete country index")
