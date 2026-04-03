# Libre DWG reader

<img width="1892" height="888" alt="Screenshot 2026-04-03 at 15 33 47" src="https://github.com/user-attachments/assets/1df9401e-dfe6-40fe-9ee0-0e8a85570611" />

Browser-only DWG prereader built with React, Vite and TypeScript. The app loads a local `.dwg`, reads it via `@mlightcad/libredwg-web`, normalizes the result into a separate scene model, renders it as SVG, and shows diagnostics for unsupported entities.

## Current scope

- Supported scene primitives and approximations: `LINE`, `LWPOLYLINE`, `POLYLINE2D`, `POLYLINE3D`, `CIRCLE`, `ARC`, `ELLIPSE`, `SPLINE`, `TEXT`, `MTEXT`, `ATTRIB`, `ATTDEF`, `LEADER`, `SOLID`, `HATCH`, `DIMENSION`
- Simple block references: `INSERT` with translate / rotate / scale and recursive guard
- reader features: local file load, SVG preview, zoom / pan, layer toggles, debug panels, SVG export
- Diagnostics: entity inventory, unsupported type counts, sample payloads, parse/render warnings

Still not in v1: exact hatch fill reproduction, exact CAD dimension/text layout, images, paper space, 3D rendering, editing.

## Development

```bash
npm install
npm run dev
```

`npm install` runs `postinstall`, which copies `libredwg-web.wasm` into `public/` so the browser build can load the WASM file predictably.

## Local DWG fixtures

Keep local sample drawings under `fixtures/local/`. That directory is gitignored on purpose.

Recommended working sets:

- `fixtures/local/small/`: simple 2D samples for quick checks
- `fixtures/local/medium/`: real-world files with layers, text and inserts
- `fixtures/local/stress/`: large or messy files for unsupported-type and performance checks

Document expectations per file in [`fixtures/README.md`](/Users/timsusawork/dev/libre-dwg-reader/fixtures/README.md).

## Tests

```bash
npm run test:run
npm run build
```

Unit coverage currently includes:

- `computeBounds`
- `worldToView`
- `arcToSvgPath`
- layer filtering
- scene building for supported entities and simple inserts
