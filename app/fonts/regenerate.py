"""Recreate the checked-in font assets; only needed when maintaining the fonts."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen

import brotli
import fontTools
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


ROOT = Path(__file__).resolve().parent
SOURCES = json.loads((ROOT / "sources.json").read_text())
if fontTools.__version__ != SOURCES["fonttools_version"] or brotli.__version__ != SOURCES["brotli_version"]:
    raise RuntimeError("Use the FontTools and Brotli versions documented in README.md.")


def download(path: str, expected_sha256: str) -> bytes:
    url = f"https://raw.githubusercontent.com/{SOURCES['repository']}/{SOURCES['commit']}/{path}"
    with urlopen(url, timeout=30) as response:
        data = response.read()
    if sha256(data).hexdigest() != expected_sha256:
        raise RuntimeError(f"Upstream checksum mismatch: {path}")
    return data


outputs: dict[str, bytes] = {}
for source in SOURCES["fonts"]:
    font_bytes = download(source["source_path"], source["source_sha256"])
    outputs[source["license_output"]] = download(source["license_path"], source["license_sha256"])
    font = TTFont(BytesIO(font_bytes), recalcTimestamp=False)
    if source["axes"]:
        # One number fixes an axis there; two keep only that part of it.
        limits = {tag: tuple(limit) if isinstance(limit, list) else limit for tag, limit in source["axes"].items()}
        limited = BytesIO()
        instantiateVariableFont(font, limits).save(limited)
        # Read it again: the subsetter needs the glyph tables complete, as they are in a saved file.
        font = TTFont(limited, recalcTimestamp=False)
    if source["unicode_range"]:
        options = subset.Options()
        options.recalc_timestamp = False
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        options.name_legacy = True
        options.name_languages = ["*"]
        options.notdef_outline = True
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=subset.parse_unicodes(source["unicode_range"]))
        subsetter.subset(font)
    font.flavor = "woff2"
    output = BytesIO()
    font.save(output)
    data = output.getvalue()
    output_sha256 = sha256(data).hexdigest()
    if output_sha256 != source["output_sha256"]:
        raise RuntimeError(f"Generated checksum mismatch: {source['output']} is now {output_sha256}")
    outputs[source["output"]] = data

# Verify every source and output before replacing any checked-in asset.
for name, data in outputs.items():
    (ROOT / name).write_bytes(data)
    print(f"{name}: {len(data)} bytes")
