# 0xKit

**A fast, offline dev toolbox for the browser.** 14 everyday utilities in one static page — no frameworks, no build step, no network calls. Everything runs locally in your tab, so your data never leaves your machine.

[![CI](https://github.com/0xpwnd69-py/0xkit/actions/workflows/ci.yml/badge.svg)](https://github.com/0xpwnd69-py/0xkit/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Dependencies](https://img.shields.io/badge/dependencies-0-2d7a4f)](#)
[![100% client-side](https://img.shields.io/badge/100%25-client--side-c2401f)](#privacy)

### [Open 0xKit →](https://0xpwnd69-py.github.io/0xkit/)

![0xKit screenshot](assets/screenshot.png)

## Tools

| Group | Tool | What it does |
|---|---|---|
| **Data** | JSON Studio | Format, validate, sort keys and minify JSON with exact error messages |
| | Base64 | UTF-8 safe encode/decode, plus the URL-safe alphabet |
| | URL Codec | Percent-encode/decode components or full URIs |
| | JWT Decoder | Inspect header, payload, `exp` / `iat` / `nbf` claims and expiry state |
| **Crypto** | Hash | SHA-1, SHA-256, SHA-384 and SHA-512 digests via WebCrypto |
| | Password Generator | Random passwords with configurable charsets and a live entropy meter |
| | UUID Generator | Bulk UUID v4 generation (1–100) with per-line and copy-all |
| **Text** | Regex Tester | Live match highlighting and capture groups in a background worker with a one-second timeout |
| | Case Converter | camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, dot.case and more |
| | Text Diff | Line-by-line LCS diff with add/remove stats |
| | Text Stats | Words, characters, sentences, lines, bytes, reading and speaking time |
| **Convert** | Timestamp Converter | Unix seconds/milliseconds ↔ ISO 8601, UTC, local and relative time |
| | Base Converter | Binary, octal, decimal, hex and base-36 using BigInt (no precision loss) |
| | Color Studio | HEX ↔ RGB ↔ HSL conversion plus WCAG contrast scoring on black/white |

## Why 0xKit?

- **Zero dependencies.** No React, no CDN fonts, no analytics, no telemetry. Just three files: `index.html`, `styles.css`, `app.js`.
- **Works offline.** Open `index.html` from disk or host it anywhere static — it never makes a network request.
- **Fast and keyboard friendly.** Press `/` to search tools, switch tools with deep links like `#json` or `#regex`, copy any result in one click.
- **Safe rendering.** User input is never injected as HTML — outputs are built with `textContent` / DOM nodes only.
- **Tested logic.** Pure tool functions live in `kit.js` and are covered by `node:test` unit tests.

## Run locally

No install, no build:

```bash
git clone https://github.com/0xpwnd69-py/0xkit
cd 0xkit
# either open index.html directly, or serve it:
python -m http.server 8080
# → http://localhost:8080
```

## Tests

Requires Node.js 20+:

```bash
node --test
```

## Project structure

```
0xkit/
├── index.html          # app shell
├── styles.css          # paper-and-ink UI (responsive, reduced-motion aware)
├── app.js              # UI rendering + tool wiring
├── kit.js              # pure logic (works in browser and Node)
├── test/kit.test.mjs   # unit tests for kit.js
└── .github/workflows/ci.yml
```

## Privacy

0xKit has no backend and makes zero network requests. Hashing uses the browser's built-in WebCrypto; random values come from `crypto.getRandomValues`. Your text, tokens and files never leave the page.

## License

MIT © [0xPwnd](https://github.com/0xpwnd69-py) — see [LICENSE](LICENSE).
