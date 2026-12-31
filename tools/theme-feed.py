#!/usr/bin/env python3
"""Build a public feed from the extracted NAS icon pack, entirely offline.

Usage: python3 -B src/tools/theme-feed.py ../iconpack/content feed
Only a theme's directory name, app keys and sanitized PNGs enter the feed.
The optional source manifest supplies stable IDs and ordering, never paths.
"""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import tempfile
import unicodedata
import zlib


MIB = 1024 * 1024
MAX_ICON, MAX_PACK, MAX_FEED = MIB // 2, 16 * MIB, 192 * MIB
KEY = re.compile(r"[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9][a-z0-9_-]*)*")
ID = re.compile(r"nas-[a-z0-9][a-z0-9-]{0,59}")
PNG = b"\x89PNG\r\n\x1a\n"


def check(valid, message):
    if not valid:
        raise ValueError(message)


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def read_limited(path, limit):
    check(not path.is_symlink() and path.is_file(), "expected a regular file")
    with path.open("rb") as stream:
        data = stream.read(limit + 1)
    check(0 < len(data) <= limit, "empty or oversized input file")
    return data


def clean_png(data):
    """Preserve PNG image bytes, remove metadata, reject malformed streams."""
    check(data.startswith(PNG), "bad PNG signature")
    out, compressed = bytearray(PNG), bytearray()
    pos, stride = len(PNG), 0
    has_palette = seen_data = data_closed = ended = False
    while pos < len(data):
        check(pos + 12 <= len(data), "truncated PNG chunk")
        length, kind = struct.unpack_from(">I4s", data, pos)
        end = pos + 12 + length
        check(end <= len(data) and re.fullmatch(rb"[A-Za-z]{2}[A-Z][A-Za-z]", kind),
              "invalid PNG chunk")
        check(zlib.crc32(data[pos+4:end-4]) == struct.unpack_from(">I", data, end-4)[0],
              "PNG CRC mismatch")
        body = data[pos+8:end-4]
        if kind == b"IHDR":
            check(pos == 8 and length == 13, "misplaced PNG header")
            w, h, depth, color, comp, filt, interlace = struct.unpack(">IIBBBBB", body)
            check(w == h == 256 and depth in (8, 16) and color in (0, 2, 4, 6)
                  and comp == filt == interlace == 0,
                  "expected 256x256 non-interlaced grayscale, RGB or RGBA PNG")
            stride = 1 + w * {0: 1, 2: 3, 4: 2, 6: 4}[color] * (depth // 8)
        elif kind == b"IDAT":
            check(stride and not data_closed, "misplaced PNG image data")
            seen_data = True
            compressed.extend(body)
        elif kind == b"IEND":
            check(length == 0 and end == len(data) and compressed, "invalid PNG end")
            ended = True
        elif kind == b"PLTE":
            # For truecolor PNGs the palette is only a display hint.
            check(stride and color in (2, 6) and not seen_data and not has_palette
                  and 0 < length <= 768 and length % 3 == 0, "invalid PNG palette")
            has_palette = True
            pos = end
            continue
        else:
            # Reject unknown critical chunks and images whose appearance would
            # change if their transparency or animation controls were dropped.
            check(stride and kind[0] & 32 and kind not in (b"tRNS", b"acTL", b"fcTL", b"fdAT"),
                  "unsupported PNG chunk, export as static RGBA")
            data_closed = seen_data
            pos = end
            continue
        out.extend(data[pos:end])
        pos = end
    check(ended, "missing PNG end")
    decoder = zlib.decompressobj()
    pixels = decoder.decompress(compressed, stride * 256 + 1)
    check(decoder.eof and not decoder.unconsumed_tail and not decoder.unused_data
          and len(pixels) == stride * 256 and max(pixels[::stride]) <= 4,
          "invalid PNG scanlines")
    return out


def theme_name(value):
    check(isinstance(value, str), "missing theme name")
    name = unicodedata.normalize("NFC", value)
    check(1 <= len(name.encode("utf-16-le")) <= 160 and name == name.strip() and name[0].isalnum()
          and all(c.isalnum() or c in " ·_-()（）" for c in name), "unsafe theme name")
    return name


def discover(source):
    known = {}
    manifest = source / "themes.json"
    if manifest.exists():
        obj = json.loads(read_limited(manifest, MAX_PACK))
        check(isinstance(obj, dict) and isinstance(obj.get("themes"), list), "invalid themes.json")
        for row in obj["themes"]:
            check(isinstance(row, dict), "invalid theme entry")
            name, key = theme_name(row.get("name")), row.get("id")
            check(isinstance(key, str) and ID.fullmatch(key) and name not in known
                  and key not in known.values(), "invalid or duplicate theme ID/name")
            known[name] = key
            check(len(known) <= 64, "more than 64 themes")
    found = {}
    for folder in source.iterdir():
        check(not folder.is_symlink(), "symlinks are not allowed")
        if not folder.is_dir() or folder.name.startswith((".", "__")):
            continue
        icons = {}
        for file in folder.iterdir():
            check(not file.is_symlink(), "symlinks are not allowed")
            if file.suffix.lower() != ".png":
                continue
            key = file.stem
            check(len(key) <= 180 and KEY.fullmatch(key) and key not in icons
                  and not {"constructor", "prototype"}.intersection(key.split(".")),
                  "unsafe or duplicate icon key")
            icons[key] = file
            check(len(icons) <= 512, "more than 512 icons in one theme")
        if icons:
            name = theme_name(folder.name)
            check(name not in found, "duplicate theme directory")
            found[name] = icons
            check(len(found) <= 64, "more than 64 themes")
    check(found, "no PNG themes found")
    names = [n for n in known if n in found] + sorted(found.keys() - known.keys())
    used = set()
    for name in names:
        key = known.get(name) or "nas-" + hashlib.sha256(name.encode("utf-8")).hexdigest()[:16]
        check(key not in used, "duplicate theme ID")
        used.add(key)
        yield key, name, found[name]


def make_pack(name, files):
    icons = {}
    size = len(b'{"icons":{}}')
    for key, file in sorted(files.items()):
        try:
            png = clean_png(read_limited(file, MAX_ICON))
        except (ValueError, zlib.error) as exc:
            raise ValueError(f"{name}/{key}.png: {exc}") from exc
        value = base64.b64encode(png).decode("ascii")
        size += len(key) + len(value) + 5 + bool(icons)
        check(size <= MAX_PACK, "theme pack exceeds 16 MiB")
        icons[key] = value
    data = compact({"icons": icons})
    check(len(data) <= MAX_PACK, "theme pack exceeds 16 MiB")
    return data


def build(source, output):
    check(not source.is_symlink() and source.is_dir(), "expected an unpacked directory")
    check(not output.is_symlink(), "output cannot be a symlink")
    source, output = source.resolve(), output.resolve()
    check(source != output and source not in output.parents and output not in source.parents,
          "input and output must be separate directories")
    packs = output / "packs"
    check(not packs.is_symlink() and not (output / "themes.json").is_symlink(),
          "output contains a symlink")
    themes, total = [], 0
    output.mkdir(parents=True, exist_ok=True)
    # Validate the full batch before replacing any files. Readers of the
    # previous index can still finish fetching its immutable packs.
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        stage = Path(tmp)
        for key, name, files in discover(source):
            data = make_pack(name, files)
            total += len(data)
            check(total <= MAX_FEED, "feed exceeds 192 MiB")
            digest = hashlib.sha256(data).hexdigest()
            (stage / (digest + ".json")).write_bytes(data)
            themes.append(dict(id=key, name=name, sha256=digest, bytes=len(data), count=len(files)))
        index = compact({"version": 1, "themes": themes})
        check(total + len(index) <= MAX_FEED, "feed exceeds 192 MiB")
        packs.mkdir(exist_ok=True)
        for file in stage.iterdir():
            os.replace(file, packs / file.name)
        (stage / "themes.json").write_bytes(index)
        os.replace(stage / "themes.json", output / "themes.json")
    return themes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        rows = build(args.input, args.output)
    except (OSError, ValueError, RecursionError) as error:
        parser.exit(1, f"theme-feed: {error}\n")
    print(f"{len(rows)} themes, {sum(t['count'] for t in rows)} icons, "
          f"{sum(t['bytes'] for t in rows)} packed bytes")
