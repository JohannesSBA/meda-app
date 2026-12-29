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
| `anybody.woff2` | 24,772 bytes | Full upstream coverage; one style, weight 560 at 75% width |
| `noto-sans-ethiopic.woff2` | 82,996 bytes | The main Ethiopic block, which Amharic uses, and combining marks; weight 400–700 |
| `noto-sans-ethiopic-extended.woff2` | 34,912 bytes | The other Ethiopic blocks; weight 400–700 |
| `language-names.woff2` | 1,472 bytes | The letters of "አማርኛ", cut from Noto Sans Ethiopic; weight 600 |

Fonts are the heaviest part of a first visit, so each file holds only what Meda draws.
The Latin fonts retain extended Latin glyphs for people's names. Anybody is only used
for headings (`font-title` in `app/globals.css`), always in one weight and width.

`app/layout.tsx` gives the three Ethiopic files a Unicode range and `preload: false`,
so a browser fetches one only when a page shows its letters:

- An English page fetches `language-names.woff2` for the language button, and not the
  Amharic font. A new letter in `LOCALE_NAMES` (`lib/i18n/locales.ts`) needs adding here too.
- An Amharic page fetches `noto-sans-ethiopic.woff2`.
- The extended file is for names and titles people write in other languages, such as Sebat Bet.

`tests/browser.tests/fonts.spec.ts` fails when an English page downloads more than 60 KB of
fonts, or an Amharic one more than 140 KB.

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
checks each source and license checksum, limits each font to the axes and letters in
`sources.json` with FontTools, compresses it, then verifies all generated checksums before
writing any asset. It preserves source timestamps and names for repeatable output.
When intentionally updating a font, review the new source, license and generated
checksums together and inspect English and Amharic at phone and desktop sizes.
