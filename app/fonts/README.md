# Bundled fonts

Meda uses Figtree 2.002, Anybody 1.114 and Noto Sans Ethiopic 2.102. These are the
same families used by the application, bundled as WOFF2 files so development and
production builds do not need Google Fonts network access. Next.js serves the
files from the application's own origin through `next/font/local`.

The sources and SIL Open Font License files come from `google/fonts` at commit
[`ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9`](https://github.com/google/fonts/tree/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9).
The adjacent `*-OFL.txt` files contain each family's copyright and license.
`sources.json` records pinned source paths and SHA-256 checksums for the upstream
files, licenses and generated outputs.

| File | Size | Coverage and variation axes |
| --- | ---: | --- |
| `figtree.woff2` | 27,788 bytes | Full upstream coverage; weight 300–900 |
| `anybody.woff2` | 93,032 bytes | Full upstream coverage; weight 100–900, width 50–150% |
| `noto-sans-ethiopic.woff2` | 334,144 bytes | Ethiopic and combining marks; weight 100–900, width 62.5–100% |

The Latin fonts retain extended Latin glyphs for people's names. The Ethiopic
font keeps its complete Ethiopic coverage, including extended blocks and combining
marks, while omitting duplicate Latin glyphs. Font metrics and variation axes are
preserved. `app/layout.tsx` keeps Ethiopic text on demand with `preload: false`
and an explicit Unicode range. English headers can still need this font because
their language switch names Amharic in its own script.

## Reproduce the assets

The generated files are checked in. Normal installation, development, testing and
builds need neither Python nor font-processing packages.

For a font maintenance task, use an isolated Python environment:

```bash
python3 -m venv /tmp/meda-font-build
/tmp/meda-font-build/bin/pip install fonttools==4.61.1 brotli==1.2.0
/tmp/meda-font-build/bin/python app/fonts/regenerate.py
```

Run from the repository root. The script downloads the pinned sources over HTTPS,
checks each source and license checksum, compresses the full Latin fonts and
subsets Ethiopic with FontTools, then verifies all generated checksums before
writing any asset. It preserves source timestamps and names for repeatable output.
When intentionally updating a font, review the new source, license and generated
checksums together and inspect English and Amharic at phone and desktop sizes.
