# Software Inventory — Fairing Volume Planner

**Date:** 2026-06-02  
**Repo:** https://github.com/mattcongedi-sudo/fairing-volume-planner  
**Live URL:** https://mattcongedi-sudo.github.io/fairing-volume-planner/  
**Stack:** React 18 · TypeScript · Vite 5 · Three.js 0.170 · @react-three/fiber 8 · @react-three/drei 9 · Zustand 5

---

## Table of Contents

1. [Project overview](#1-project-overview)
2. [Configuration files](#2-configuration-files)
3. [Types — `src/types.ts`](#3-types--srctypests)
4. [Store — `src/store/useStore.ts`](#4-store--srcstoreusestorets)
5. [Store — `src/store/useProjectStore.ts`](#5-store--srcstoreuseprojectstorets)
6. [Utility — `src/utils/fairingUtils.ts`](#6-utility--srcutilsfairingutilsts)
7. [Utility — `src/utils/projectStorage.ts`](#7-utility--srcutilsprojectstoragets)
8. [Utility — `src/utils/cadParser.ts`](#8-utility--srcutilscadparserts)
9. [Entry — `src/main.tsx`](#9-entry--srcmaintsx)
10. [Root component — `src/App.tsx`](#10-root-component--srcapptsx)
11. [Scene — `src/components/Scene/index.tsx`](#11-scene--srccomponentssceneindextsx)
12. [Scene — `src/components/Scene/FairingMesh.tsx`](#12-scene--srccomponentsscenefairingmeshtsx)
13. [Scene — `src/components/Scene/ShapeObject.tsx`](#13-scene--srccomponentssceneshapeobjecttsx)
14. [UI — `src/components/UI/FairingPanel.tsx`](#14-ui--srccomponentsuifairingpaneltsx)
15. [UI — `src/components/UI/ShapesPanel.tsx`](#15-ui--srccomponentsuishapespaneltsx)
16. [UI — `src/components/UI/PropertiesPanel.tsx`](#16-ui--srccomponentsuipropertiespaneltsx)
17. [UI — `src/components/UI/ProjectModal.tsx`](#17-ui--srccomponentsuiprojectmodaltsx)
18. [UI — `src/components/UI/CadImportModal.tsx`](#18-ui--srccomponentsuicadimportmodaltsx)
19. [Stylesheet — `src/index.css`](#19-stylesheet--srcindexcss)
20. [Data file — `integration_configs.fvp.json`](#20-data-file--integration_configsfvpjson)
21. [CI/CD — `.github/workflows/deploy.yml`](#21-cicd--githubworkflowsdeployyml)
22. [Dependency summary](#22-dependency-summary)

---

## 1. Project overview

A browser-only single-page application for visualising how satellites fit inside a rocket payload fairing. Users configure the fairing's inner cross-sectional profile as a series of (height, radius) points, then add and arrange 3D primitive shapes — boxes, cylinders, and frustums — to represent satellite bodies and adapter hardware. Shapes that exceed the inner fairing boundary are highlighted red. Integration configurations (groups of shapes) can be shown or hidden independently to compare candidate packing arrangements.

All state is stored in the browser (Zustand in-memory + `localStorage` persistence). There is no server; the deployed build is a static bundle served from GitHub Pages.

---

## 2. Configuration files

### `package.json`

| Field | Value / note |
|---|---|
| `name` | `fairing-volume-tool` |
| `type` | `module` (ESM throughout) |
| `scripts.dev` | `vite` — starts dev server on port 5173 |
| `scripts.build` | `vite build` — produces `dist/` |
| `scripts.preview` | `vite preview` — serves `dist/` locally |

**Runtime dependencies:** `three`, `@react-three/fiber`, `@react-three/drei`, `react`, `react-dom`, `zustand`.  
**Dev dependencies:** TypeScript, Vite, `@vitejs/plugin-react`, Three.js + React type stubs.

### `vite.config.ts`

Purpose: Vite build configuration.

```
base = process.env.VITE_BASE ?? '/'
```

The `VITE_BASE` environment variable is injected by the GitHub Actions workflow to set the asset path prefix to `/fairing-volume-planner/` for Pages deployment. Without it (local dev, Netlify, Vercel), `base` is `/`.

**Risk:** If someone deploys to a different subdirectory without setting `VITE_BASE`, all asset URLs will be wrong and the app will fail to load.

### `tsconfig.json`

Strict TypeScript with `bundler` module resolution, `react-jsx` JSX transform. `noEmit: true` — TypeScript is used only for type checking; Vite handles the actual transpilation.

**Note:** `noUnusedLocals` and `noUnusedParameters` are both `false`, so dead code is not flagged by the compiler.

### `.gitignore`

Excludes `node_modules/`, `dist/`, `.env`, `.env.local`, `*.local`, `.DS_Store`, `Thumbs.db`. The `dist/` exclusion is significant: deployment is handled by CI, not by committing the build output.

---

## 3. Types — `src/types.ts`

**Purpose:** Single source of truth for all domain types shared across stores, utilities, and components. Contains no runtime code — TypeScript erases all of this at build time.

### Key interfaces

| Interface | Fields | Notes |
|---|---|---|
| `FairingPoint` | `height: number`, `radius: number` | One point on the inner profile. Heights are in metres above the base. |
| `FairingConfig` | `name`, `points[]`, `wallThickness`, `visible`, `segments` | Full fairing descriptor. `segments` controls the polygon count of the `LatheGeometry`. |
| `BoxDimensions` | `width`, `height`, `depth` | All in metres. `height` is the Y (vertical) extent. |
| `CylinderDimensions` | `radius`, `height` | Radius applies equally at both ends. |
| `FrustumDimensions` | `radiusBottom`, `radiusTop`, `height` | `radiusTop = 0` produces a true cone. |
| `SceneShape` | `id`, `type`, `label`, `position[3]`, `rotation[3]`, `dimensions`, `color`, `mass`, `notes`, `visible` | Central scene entity. `dimensions` is a union of the three dimension types. |
| `ShapeGroup` | `id`, `name`, `shapeIds[]`, `visible` | Groups reference shapes by ID. A shape belongs to at most one group. |

### Type union: `ShapeType`
`'box' | 'cylinder' | 'frustum'`

### Assumptions / risks
- All numeric values are **metres** — there is no unit guard. Data loaded from older saves or external JSON receives no dimensional validation.
- `dimensions` is a plain union, not a discriminated union keyed by `type`. Callers must cast manually (`dims as BoxDimensions`), which silently passes type checking even if the wrong cast is applied.
- `position` and `rotation` are fixed-length tuples `[number, number, number]`. If JSON deserialization produces an array of wrong length, TypeScript will not catch it at runtime.

---

## 4. Store — `src/store/useStore.ts`

**Purpose:** Primary application state store. Holds the fairing configuration, all scene shapes, all groups, and scene-tool state. Exposes a flat API of actions.

**External dependency:** `zustand` v5 (`create`). `getShapeHalfHeight` and `getShapeTop` are imported from `fairingUtils.ts`.

### State fields

| Field | Type | Default | Description |
|---|---|---|---|
| `fairing` | `FairingConfig` | Falcon 9 5.2m profile | The active fairing descriptor |
| `shapes` | `SceneShape[]` | `[]` | All shapes in the scene |
| `groups` | `ShapeGroup[]` | `[]` | All integration configuration groups |
| `selectedId` | `string \| null` | `null` | ID of the currently selected shape |
| `transformMode` | `'translate' \| 'rotate'` | `'translate'` | Active transform gizmo mode |
| `gridSnap` | `boolean` | `false` | Whether to quantise drag positions |
| `gridSize` | `number` | `0.1` | Grid cell size in metres |
| `isDragging` | `boolean` | `false` | True while a TransformControls drag is active; disables OrbitControls |
| `cameraPreset` | `string \| null` | `null` | One-shot signal consumed by `CameraController` |

### Key actions

| Action | Inputs | Effect |
|---|---|---|
| `updateFairingField` | `Partial<FairingConfig>` | Shallow-merges updates into `fairing`. Used for name, wallThickness, segments, visible, and points. |
| `updateFairingPoint` | `index, Partial<FairingPoint>` | Updates one profile point; re-sorts by height if `height` changed. |
| `addFairingPoint` | — | Appends a point 1 m above and 0.3 m narrower than the last; radius floor of 0.05 m. |
| `addShape` | `ShapeType` | Creates a shape with defaults, assigns a palette colour, auto-selects it. |
| `removeShape` | `id` | Removes shape from `shapes[]` and from any group's `shapeIds[]` atomically. |
| `duplicateShape` | `id` | Clones shape, offsets +0.3 m in X and Z, places as ungrouped. |
| `toggleShapeVisible` | `id` | Flips the shape's own `visible` flag. |
| `assignShapeToGroup` | `shapeId, groupId \| null` | Removes shape from all groups, then adds to the target group (atomic). |
| `toggleGroupVisible` | `id` | Flips the group's `visible` flag. |
| `removeGroup` | `id` | Removes the group; member shapes become ungrouped (not deleted). |
| `snapToFloor` | `id` | Sets `position[1] = height/2` so the bottom face sits at Y = 0. |
| `centerOnAxis` | `id` | Sets `position[0] = 0, position[2] = 0`. |
| `stackAbove` | `id, targetId` | Places shape so its bottom face is flush with the top of the target shape. |

### Assumptions / risks

- **Module-level counters.** `idCounter` (shapes) and `groupCounter` (groups) are module-level `let` variables. They reset to `1` whenever the module is re-executed (hot-module replacement after editing this file, or a hard browser refresh). IDs therefore restart from `shape-1`, potentially colliding with shape IDs in a project loaded from `localStorage`. In practice this only causes a visual label mismatch, but it could cause group membership linkage to break if a newly created shape gets the same ID as one still referenced in a loaded group.

- **Default fairing is hardcoded.** The Falcon 9 5.2m profile (`DEFAULT_FAIRING`) is duplicated in `ProjectModal.tsx` as `RESET_FAIRING`. If the default is updated in one place, it must be manually updated in the other.

- **No input validation on `updateShape`.** Any partial `SceneShape` can be applied; there is no bounds checking on dimensions or positions.

- **Zustand shallow merge.** `setState` performs a top-level shallow merge. Nested fields within `fairing` are correctly replaced when `updateFairingField` creates a new object. This pattern is sound but requires all actions that modify nested state to spread the parent correctly.

---

## 5. Store — `src/store/useProjectStore.ts`

**Purpose:** Holds UI-only project session metadata: the current project's name and ID, the dirty flag, modal visibility, and the transient save-feedback indicator. Deliberately separated from `useStore` so that editing this file (which happens less often) does not trigger a hot-module replacement reset of the main data store.

**External dependency:** `zustand` v5.

### State fields

| Field | Type | Description |
|---|---|---|
| `currentProjectId` | `string \| null` | Matches a `StoredProject.id` in `localStorage`, or `null` if unsaved |
| `currentProjectName` | `string` | Display name shown in the header |
| `isDirty` | `boolean` | True after any shape/fairing/group change not yet explicitly saved |
| `showModal` | `boolean` | Controls Projects modal visibility |
| `savedFeedback` | `boolean` | Drives a brief "✓" indicator after a successful save |

### Key actions

| Action | Effect |
|---|---|
| `setCurrentProject(id, name)` | Sets id + name and clears `isDirty` |
| `setCurrentProjectName(name)` | Sets name and sets `isDirty = true` |
| `setDirty(v)` | Directly sets the dirty flag (called by the autosave subscription) |

### Risks
- `isDirty` is set by the `useStore` subscription in `App.tsx`. If that subscription is somehow not established (e.g., mount ordering issue), the dirty indicator will never activate.
- The `savedFeedback` flag relies on a `setTimeout` to clear itself; if the component unmounts during that window the `setSavedFeedback(false)` call fires against an unmounted store update (harmless in Zustand but conceptually loose).

---

## 6. Utility — `src/utils/fairingUtils.ts`

**Purpose:** Pure geometric calculations for the fairing inner wall — radius interpolation and shape containment testing. No React, no DOM. All functions are referentially transparent given the same inputs.

**External dependency:** Types from `../types`.

### Functions

#### `getRadiusAtHeight(points, y) → number`

Linearly interpolates the fairing inner radius at height `y` from the sorted profile point array. Returns `0` if `y` is below `points[0].height` or above `points[last].height` — a value of `0` is used by `isShapeInsideFairing` as a signal that the queried height is outside the fairing envelope entirely.

**Assumption:** `points` is sorted ascending by `height`. The store's `updateFairingPoint` ensures this for user edits, and `normalise()` in `projectStorage` does not re-sort on load. If a malformed project file has unsorted points, the function may return an incorrect radius.

#### `isShapeInsideFairing(shape, points) → boolean`

Tests whether a shape is fully within the fairing at all heights. Samples 13 evenly-spaced heights across the shape's vertical extent (constant `STEPS = 12`, giving 13 sample planes).

| Shape type | Test method |
|---|---|
| `box` | At each sample height: 4 XZ-plane corners checked against `sqrt(x² + z²) ≤ r(h)` |
| `cylinder` | At each sample height: `sqrt(px² + pz²) + radius ≤ r(h)` |
| `frustum` | At each sample height: frustum radius interpolated linearly bottom→top, same distance test as cylinder |

Returns `false` immediately on the first violation; returns `true` only if all samples pass.

**Risks:**
- **Sampling accuracy.** 12 steps is a coarse sample. A very thin section of fairing profile (e.g., a narrow waist between two profile points) could be missed if both sample points around it happen to pass. The result would be a false-positive "inside" result.
- **Box corner test vs. rotated boxes.** The 4-corner test uses the shape's XZ footprint corners in **world space**, assuming no XZ rotation. If a box is rotated around the Y-axis, the corners tested are still the original axis-aligned corners, not the rotated ones. The interference indicator will be wrong for rotated boxes.
- **Frustum assumption.** The frustum interference test assumes the frustum is centred on the fairing axis (X=0, Z=0 offset) and not rotated. A frustum placed off-axis will have its interference computed from its centre distance, not its actual perimeter.

#### `getShapeHalfHeight(shape) → number`

Returns `shape.dimensions.height / 2`. Works for all three dimension types because all three interfaces include a `height` field.

#### `getShapeTop(shape) → number`

Returns `shape.position[1] + getShapeHalfHeight(shape)`. Used by `stackAbove` in the store.

---

## 7. Utility — `src/utils/projectStorage.ts`

**Purpose:** All persistence operations against `localStorage`. Provides save, load, delete, autosave, export-to-file, and import-from-file for `StoredProject` objects.

**External dependencies:** Types from `../types`. No third-party libraries; uses browser Web APIs (`localStorage`, `Blob`, `URL.createObjectURL`, `File.text()`).

### localStorage keys

| Key | Contents |
|---|---|
| `fairing_tool_projects` | JSON array of all explicitly saved `StoredProject` objects |
| `fairing_tool_autosave` | JSON object `{ fairing, shapes, groups }` — last auto-saved state |

### Interface: `StoredProject`

```ts
{ id, name, savedAt, fairing, shapes, groups }
```

The `savedAt` field is an ISO 8601 string used for sorting in the modal.

### Functions

#### `normalise(raw) → StoredProject` *(private)*

Fills in fields missing from older save formats:
- `shapes[i].visible` defaults to `true` if absent
- `groups` defaults to `[]` if absent
- `id`, `name`, `savedAt` get fallback values

**Risk:** The `shapes` array is cast through `any[]` before re-mapping, bypassing TypeScript's type safety. An unexpected shape structure in the JSON will not be caught until it causes a runtime error elsewhere.

#### `getProjects() → StoredProject[]`

Reads and parses `localStorage['fairing_tool_projects']`. Returns `[]` on any parse error.

#### `saveProject(name, fairing, shapes, groups, existingId?) → StoredProject`

Upserts a project: removes any existing entry with the same ID, then appends the new one. Uses `Date.now()` as the ID for new projects, making IDs non-sequential but practically unique.

**Risk:** Concurrent tabs using the same browser profile would each call `getProjects()` → modify → `setItem()`, creating a last-write-wins race condition. In practice, single-user single-tab usage makes this unlikely.

#### `deleteProject(id) → void`

Filters out the project by ID and writes back the array.

#### `loadAutosave() → { fairing, shapes, groups } | null`

Returns `null` if absent, if parsing fails, or if the stored object lacks a `fairing` field or `shapes` array.

#### `saveAutosave(fairing, shapes, groups) → void`

Silently swallows all errors (including `QuotaExceededError`). If localStorage is full, the autosave silently fails — the user will not be warned and the last autosave may be stale.

#### `exportProjectFile(name, fairing, shapes, groups) → void`

Creates a `Blob`, allocates an object URL, programmatically clicks an `<a>` element to trigger a browser download. The file extension is `.fvp.json`.

**Risk:** Some browsers and popup/download blockers may suppress the programmatic click. The function provides no feedback if the download is blocked.

#### `importProjectFile(file) → Promise<StoredProject | null>`

Reads a `File` as UTF-8 text, parses JSON, validates that `fairing` and `shapes` exist, then runs `normalise`. Returns `null` on any failure.

**Risk:** No schema validation beyond checking that `fairing` and `shapes` are present. A malformed but structurally plausible JSON file could load successfully and corrupt the active session.

---

## 8. Utility — `src/utils/cadParser.ts`

**Purpose:** Parses STEP/STP files in the browser, extracts a 3D axis-aligned bounding box from all `CARTESIAN_POINT` entities, and converts extents to metres. Also handles SLDPRT detection and provides a helper to map raw extents to tool box dimensions.

**External dependencies:** None — pure JavaScript regex and browser Web APIs (`FileReader` / `ArrayBuffer`).

### Exported types

| Type | Description |
|---|---|
| `ParsedCAD` | Filename, detected unit, conversion factor, point count, raw extents, curved-geometry flag |
| `ParseError` | Discriminated union: `'sldprt'`, `'not_step'`, `'no_geometry'`, `'unknown'` |

### Functions

#### `parseCADFile(file) → Promise<ParsedCAD>`

1. Reads the full file as `ArrayBuffer`.
2. Checks first 8 bytes against the OLE2 signature (`D0 CF 11 E0 A1 B1 1A E1`) — if matched, throws `{ type: 'sldprt' }`.
3. Decodes as UTF-8 text; checks for `ISO-10303-21` header — if absent, throws `{ type: 'not_step' }`.
4. Calls `detectUnit` to find the conversion factor.
5. Scans all `CARTESIAN_POINT` entities with a compiled regex, computing min/max in X, Y, Z.
6. If no points found, throws `{ type: 'no_geometry' }`.
7. Returns raw extents (in native units) plus the conversion factor, point count, and curve flag.

The `CARTESIAN_POINT` regex handles:
- Zero or more whitespace between tokens (including newlines in multi-line definitions)
- Any quoted name string
- Integer, decimal, and scientific notation (`1.23E+02`, `-5.6e-01`)

#### `resolveBoxDimensions(parsed, axisUp) → { width, height, depth }` (metres)

Maps the three raw extents to tool coordinates:
- `axisUp = 'Y'`: X→width, Y→height (vertical), Z→depth
- `axisUp = 'Z'`: X→width, Z→height (vertical), Y→depth

Multiplies by `parsed.factor` before returning.

#### `detectUnit(text)` *(private)*

Regex-matches the STEP unit declaration:

| Pattern | Result |
|---|---|
| `SI_UNIT(...MILLI., .METRE.)` | mm → ×0.001 |
| `SI_UNIT(...CENTI., .METRE.)` | cm → ×0.01 |
| `SI_UNIT(...$, .METRE.)` | m → ×1 |
| `CONVERSION_BASED_UNIT('INCH'...)` | in → ×0.0254 |
| *(no match)* | Assumes mm → ×0.001 |

#### `isOLE2Binary(bytes)` *(private)*

Tests first 8 bytes against the fixed OLE2 magic number.

### Risks and assumptions

- **All CARTESIAN_POINT entities included.** The bounding box is computed from every 3D point in the file, including axis placement origins (coordinate system origins, often `0,0,0`), direction vectors stored as points, and B-spline control points (which form a convex hull around, but do not perfectly match, the actual surface). For boxy models this is accurate; for highly curved or off-origin models, results may be slightly inflated or in the wrong coordinate frame.
- **Entire file loaded into memory.** Large STEP files (50+ MB) are decoded twice — once as `Uint8Array` and once as a full UTF-8 string — doubling peak memory use. No streaming or chunked processing is implemented.
- **Main thread blocking.** The `regex.exec` loop runs synchronously on the main thread. For large files this can block the UI for several seconds. No Web Worker is used.
- **SLDPRT not supported.** The OLE2 check identifies SolidWorks binaries and throws a typed error; the calling UI (`CadImportModal`) renders a user-facing instruction to export as STEP first.
- **Unit detection can fail silently.** If the STEP file uses a non-standard unit declaration, the fallback to mm may produce dimensions that are off by orders of magnitude. The UI shows a size warning if any converted dimension exceeds 100 m or is below 1 mm.

---

## 9. Entry — `src/main.tsx`

**Purpose:** React application entry point. Renders `<App>` into `#root` under `StrictMode`.

**Dependencies:** `react`, `react-dom/client`, `./index.css`, `./App`.

No logic beyond bootstrapping. `StrictMode` causes effects to run twice in development, which is relevant to the `useEffect` in `App.tsx` that seeds the "Payload Fairing 1.5m" project.

---

## 10. Root component — `src/App.tsx`

**Purpose:** Application shell. Owns the three-panel layout (Fairing | Scene | Shapes+Properties), mounts the header, manages the autosave lifecycle, and registers global keyboard shortcuts.

**External dependencies:** React, both Zustand stores, all UI panel components, `projectStorage` utilities.

### Internal components

#### `ProjectControls`

Renders the project name display, unsaved-changes dot, Save button, and Projects button in the header. Calls `saveProject` directly via `useStore.getState()` (non-reactive imperative read) to avoid re-rendering on every store change.

#### `Header`

Renders brand logo (inline SVG), `ProjectControls`, transform mode toggle, grid snap controls, and view preset buttons.

### `App` lifecycle effects

#### Mount effect (runs once, `[]` deps)

1. **Autosave restore:** if `useStore.shapes.length === 0` (browser was hard-refreshed, resetting Zustand), loads from `localStorage['fairing_tool_autosave']` and calls `useStore.setState`.
2. **Initial seed:** checks for a project named `'Payload Fairing 1.5m'` in `localStorage`. If absent, saves the current state under that name. This is a one-time migration that ran when the feature was first added; it persists as dead-code for users who already have that project saved.
3. **Immediate autosave:** writes the current state to `localStorage['fairing_tool_autosave']` regardless.
4. **Autosave subscription:** subscribes to `useStore` changes; when `fairing`, `shapes`, or `groups` changes, debounces 800 ms then writes to autosave and sets `isDirty = true`.

#### Keyboard handler effect

Registered on `window`, re-runs when `selectedId` or any of the action references changes.

| Key | Action | Guard |
|---|---|---|
| `Ctrl+S` | Save current project (or open modal if unnamed) | Always active |
| `T` | Set transform mode to translate | Skipped in input fields |
| `R` | Set transform mode to rotate | Skipped in input fields |
| `F` | Snap selected shape to floor | Skipped in input fields |
| `Delete` / `Backspace` | Remove selected shape | Skipped in input fields |
| `Escape` | Deselect all | Skipped in input fields |

### Risks and assumptions

- **Hardcoded project name.** The string `'Payload Fairing 1.5m'` on line 148 is a one-off seed left from early development. Every new user will have this project created in their localStorage on first load. This is harmless but confusing — the seeded project will contain an empty scene (no shapes), which is not particularly useful as a template.
- **Autosave on empty store.** If the Zustand store is at defaults (empty shapes) on mount and there is no autosave, the seed effect saves an empty `'Payload Fairing 1.5m'` project. The autosave restore only fires when `shapes.length === 0`, which means a user who deliberately cleared all their shapes will have them restored from autosave on next refresh — potentially unexpected.
- **`Backspace` as delete.** The `Backspace` key removes the selected shape when focus is not on an input. On some operating systems `Backspace` also navigates back in the browser; the guard against input fields is correct but the browser-back interaction depends on whether focus is properly managed.

---

## 11. Scene — `src/components/Scene/index.tsx`

**Purpose:** Three.js canvas setup, scene graph, lighting, floor grid, and camera control. The entire Three.js world lives inside the `<Canvas>` element created here.

**External dependencies:** `@react-three/fiber` (`Canvas`, `useThree`), `@react-three/drei` (`OrbitControls`, `Grid`), `three`.

### Internal components

#### `CameraController`

Lives inside the `<Canvas>` context (required to access `useThree`). Watches `cameraPreset` in the store; when non-null, imperatively sets `camera.position` and `controls.target`, calls `controls.update()`, then clears the preset.

Preset positions (world units = metres):

| Preset | Camera position | Look-at target |
|---|---|---|
| `front` | `[0, 5.5, 18]` | `[0, 5.5, 0]` |
| `side` | `[18, 5.5, 0]` | `[0, 5.5, 0]` |
| `top` | `[0, 22, 0.01]` | `[0, 0, 0]` |
| `iso` | `[10, 9, 10]` | `[0, 5.5, 0]` |

The `0.01` Z offset in the top view prevents gimbal lock in `OrbitControls`.

`OrbitControls` is disabled (`enabled={!isDragging}`) while a `TransformControls` drag is active, preventing the camera from orbiting while the user moves a shape.

#### `SceneContent`

Composes the full scene graph: ambient light, two directional lights (key + fill), `@react-three/drei` `Grid`, an `axesHelper`, `FairingMesh`, all `ShapeObject` instances, an invisible deselect plane, and `CameraController`.

The invisible deselect plane is a 200×200 m mesh at `y = −0.5`, rotated flat. Clicking it calls `selectShape(null)`. Without this, clicks on empty space would hit nothing and leave the selection unchanged.

#### `Scene` (default export)

Wraps everything in `<Canvas>` with:
- Initial camera: position `[10, 9, 10]`, FOV 50°, near 0.1, far 200 m
- PCFSoftShadowMap for smooth shadow edges
- `background: '#0d1117'` (dark navy) via `style`

**Risks:**
- The OrbitControls `target` is hardcoded to `[0, 5.5, 0]` (mid-fairing height). If the fairing is very short, the default view will look at empty space above it.
- Camera far plane of 200 m means shapes placed more than 200 m from the camera will be clipped. This is not a realistic concern for fairing volumes but could be hit if a user enters an extreme position.
- The `CameraController` ref type is `any`, bypassing TypeScript's type checks on the OrbitControls instance.

---

## 12. Scene — `src/components/Scene/FairingMesh.tsx`

**Purpose:** Renders the payload fairing as a 3D surface of revolution using `THREE.LatheGeometry`. Draws the inner volume boundary, a wireframe overlay, the outer shell, and a base ring indicator.

**External dependencies:** `three`, `@react-three/fiber` (via JSX elements), `useStore`.

### Geometry construction

Two `LatheGeometry` objects are created inside `useMemo`, both keyed on `fairing.points` and `fairing.segments`:

- **Inner wall:** profile points mapped to `THREE.Vector2(radius, height)`.
- **Outer wall:** same points with `radius + wallThickness`.

Both geometries are recreated whenever the profile or segment count changes.

### Render layers

| Layer | Geometry | Material | Opacity | Notes |
|---|---|---|---|---|
| Inner fill | Inner LatheGeo | MeshStandard, DoubleSide | 0.08 | `depthWrite: false` prevents Z-fighting with shapes |
| Inner wireframe | Inner LatheGeo | MeshBasic, wireframe | 0.25 | Gives structural clarity to the profile shape |
| Outer shell | Outer LatheGeo | MeshStandard, DoubleSide | 0.06 | Very subtle; indicates the actual wall thickness |
| Base ring | RingGeometry | MeshBasic, DoubleSide | 0.50 | At Y = first profile point height; shows mounting interface |

The component returns `null` when `fairing.visible` is false, or when either geometry fails to build (fewer than 2 profile points).

### Risks

- **Geometry not disposed.** When profile points change, `useMemo` creates new `LatheGeometry` objects but the old ones are not explicitly disposed. Three.js geometries allocate GPU memory (VBOs); accumulated stale geometries are a memory leak during a long editing session. The leak is bounded by the number of profile edits the user performs.
- **LatheGeometry open ends.** The lathe surface has no caps at the base or tip. The visualization relies on the user understanding that the profile is a surface of revolution. The base ring partially compensates for this.
- **Minimum 2 points.** With only 1 profile point, `geo` is `null` and the entire fairing disappears without warning.

---

## 13. Scene — `src/components/Scene/ShapeObject.tsx`

**Purpose:** Renders a single shape (box, cylinder, or frustum) in the Three.js scene. Manages selection highlighting, transform gizmo attachment, interference colour coding, and position synchronisation between the Zustand store and the Three.js mesh.

**External dependencies:** `@react-three/fiber`, `@react-three/drei` (`TransformControls`), `three`, `useStore`, `fairingUtils`, types.

### Internal component: `TCWrapper`

Mounted only when the shape is selected and the mesh ref is populated. Attaches the `@react-three/drei` `TransformControls` gizmo to the mesh object. All event listener setup uses Three.js's native event dispatcher (not React events) via `useEffect`, which guarantees the ref is set before listeners are attached.

Event handlers:

| Three.js event | Handler |
|---|---|
| `dragging-changed` | Sets `isDragging` in store; on drag-end, commits final position/rotation to store |
| `objectChange` | If grid snap is enabled (read from `useStore.getState()` to avoid stale closures), quantises `mesh.position` to the nearest grid multiple; commits position to store for live updates |

Grid snap reads the current store state imperatively at event time (`useStore.getState()`), avoiding stale closure issues without needing to include store fields in effect dependencies.

Cleanup: re-enables OrbitControls (`setIsDragging(false)`) and removes event listeners when the component unmounts.

### `ShapeObject` component

**Hook ordering (important):** All hooks (`useStore`, `useState`, `useRef`, `useMemo`, `useEffect`) are declared before any conditional logic. The early-return visibility guard (`if (!effectivelyVisible) return null`) comes after all hooks, in compliance with the React Rules of Hooks. This was a deliberate fix — the original code had an early return mid-hook-list that crashed on visibility toggle.

**Effective visibility:** A shape is rendered only if `shape.visible === true` AND (no containing group OR the group's `visible === true`).

**Interference colouring:** `isShapeInsideFairing` is called inside `useMemo` keyed on `shape` and `fairingPoints`. Result: normal `shape.color` if inside; `'#ff4444'` if outside.

**Position sync:** A `useStore.subscribe` callback tracks the `isDragging` state for this specific shape. A second `useEffect` syncs `mesh.position` and `mesh.rotation` from the store whenever the stored values change — but only when not dragging, to avoid fighting the TransformControls during a drag.

**Geometry selection:**

| `shape.type` | Three.js geometry |
|---|---|
| `'box'` | `BoxGeometry(width, height, depth)` |
| `'frustum'` | `CylinderGeometry(radiusTop, radiusBottom, height, 32)` |
| `'cylinder'` | `CylinderGeometry(radius, radius, height, 32)` |

Note: Three.js `CylinderGeometry` arguments are `(radiusTop, radiusBottom, ...)` — the frustum mapping is intentional.

Selected shapes receive a white wireframe overlay (a second mesh with the same geometry) and the `TCWrapper`.

### Risks

- **Rotated box interference accuracy.** Rotation is rendered and stored but the interference check in `fairingUtils` uses world-space axis-aligned corners — it does not account for rotation. A rotated box will display the wrong interference colour.
- **Grid snap on Y axis.** Grid snap quantises all three axes equally, including height (Y). This can make fine height adjustments difficult if a large grid size is selected.
- **Duplicate geometry objects.** The wireframe overlay creates a second mesh with a new JSX geometry element. Although the geometry parameters are identical, Three.js creates two separate GPU buffer objects. This is a minor inefficiency; sharing a `useRef`-cached geometry would be cleaner.
- **`mesh.rotation.set(rx, ry, rz)` uses Euler angles** stored as a plain `[number, number, number]` tuple. The Euler order is the Three.js default (`'XYZ'`), which is not recorded anywhere in the store. If the user applies rotations and then reloads, the order is assumed correct.

---

## 14. UI — `src/components/UI/FairingPanel.tsx`

**Purpose:** Left sidebar panel for editing the fairing configuration: name, inner profile points, wall thickness, polygon smoothness, visibility toggle, and profile-copy from another saved project.

**External dependencies:** React, `useStore`, types, `getProjects` from `projectStorage`.

### Internal component: `PointRow`

One editable table row per profile point. Uses **local state** (`localH`, `localR`) as an editing buffer so that each keystroke does not trigger a store update and re-sort.

Values are committed to the store on `blur` or `Enter`. If the committed value fails validation (non-numeric, negative), the input reverts to the stored value.

**Sync fix:** Two `useEffect` hooks synchronise `localH` / `localR` from props whenever `point.height` or `point.radius` changes externally (project load, re-sort after edit). This prevents stale values from persisting when switching projects.

### `FairingPanel` component

**Copy profile from project:** An uncontrolled `<select>` element reads `getProjects()` directly during render (a `localStorage` read on every render cycle). Selecting a project ID calls `updateFairingField({ points: project.fairing.points })` and resets the select via a `useRef`. Only profile points are copied; name, wall thickness, segments, and visibility are not affected.

**Add point:** New points are added 1 m above and 0.3 m narrower than the last point, with a minimum radius of 0.05 m. This heuristic assumes the profile always tapers toward the top.

### Risks

- **`key={i}` on `PointRow`.** Index-based keys mean React reuses the same component instance when the point count doesn't change. The `useEffect` sync handles this correctly, but if a future change removes or reorders points without triggering the `point.height/radius` dependencies, stale values could reappear.
- **`getProjects()` called during render.** This is a synchronous `localStorage` read on every render of `FairingPanel`. For users with many saved projects the JSON parse adds a small but real cost. A `useMemo` or `useState` with lazy init would be more efficient.
- **No profile validation.** The panel allows any combination of heights and radii, including profiles with negative radii, a single point, or heights out of order before the sort. The geometry will silently produce unexpected results for degenerate profiles.

---

## 15. UI — `src/components/UI/ShapesPanel.tsx`

**Purpose:** Right sidebar panel for adding shapes, creating integration configuration groups, and viewing the shape list. Provides per-shape and per-group visibility toggles.

**External dependencies:** React, `useStore`, `fairingUtils`, types, `CadImporter` from `CadImportModal`.

### Internal components

#### `EyeBtn`

Reusable inline SVG open/closed eye button. Calls `e.stopPropagation()` before invoking `onToggle()` to prevent the click from also selecting the parent shape row.

#### `ShapeRow`

One row per shape in the list. Shows colour dot (red if outside fairing), label, type tag, eye button, and (on hover/select) duplicate and delete buttons. The `groupHidden` prop dims the row when the containing group is hidden, even if the shape's own `visible` is true.

#### `GroupSection`

Collapsible section for one integration configuration group. Local state tracks:
- `collapsed` (bool) — survives re-renders but resets on component unmount
- `editing` (bool) — inline rename mode
- `nameInput` (string) — editing buffer for the group name

Inline rename: double-click the group name to enter edit mode; `blur` or `Enter` commits; `Escape` cancels. Uses `autoFocus` on the input when entering edit mode.

Delete: confirms with a `window.confirm` dialog. If confirmed, calls `removeGroup` — shapes become ungrouped, not deleted.

#### `ShapesPanel` (default export)

Computes `outsideIds` (Set of shape IDs failing `isShapeInsideFairing`) on every render. This is O(n × STEPS) per render — acceptable for small shape counts (< 100) but would degrade for large scenes.

Renders groups first (in store order), then ungrouped shapes under an "Ungrouped" label if both groups and ungrouped shapes exist.

### Risks

- **Interference recalculated every render.** `isShapeInsideFairing` is called for every shape on every `ShapesPanel` render, including renders triggered by unrelated state changes (e.g., `isDragging` toggling). For large shape counts this could cause UI lag. A `useMemo` keyed on `[shapes, fairingPoints]` would be appropriate.
- **Group `collapsed` state lost on group re-add.** Because `GroupSection` uses local `useState` for `collapsed`, deleting and re-adding a group always starts collapsed=false. This is a minor UX inconvenience, not a bug.
- **`window.confirm` for group deletion.** This is a blocking browser dialog that cannot be styled or animated. It may be suppressed in some embedded browser contexts.

---

## 16. UI — `src/components/UI/PropertiesPanel.tsx`

**Purpose:** Right sidebar sub-panel that appears when a shape is selected. Provides editable fields for label, position, dimensions, colour, mass, group assignment, snap operations, stack-above, and notes.

**External dependencies:** React, `useStore`, types.

### Internal component: `NumField`

A labelled number input with an editing buffer pattern. Values are committed on `blur` or `Enter`. Invalid (non-numeric, below minimum) values revert.

**Synchronisation during drag:** Contains a pattern that detects when the store value differs from the displayed value while no input is focused, and directly calls `setLocal()` during render:

```ts
if (parseFloat(local) !== value && document.activeElement?.tagName !== 'INPUT') {
  setLocal(String(parseFloat(value.toFixed(3))));
}
```

This is technically a state update during render, which React's rules discourage. It works in practice because it conditionally calls `setLocal` (which triggers a synchronous re-render correction) only when the component is not focused. A cleaner implementation would use `useEffect`.

### `PropertiesPanel` component

Only renders when `selectedId` matches a known shape. If the shape is hidden (visibility toggled off), the panel continues to display, allowing dimension editing of invisible shapes.

**Snap actions:**

| Button | Store action | Effect |
|---|---|---|
| Snap to Floor | `snapToFloor(id)` | `position[1] = height/2` |
| Centre on Axis | `centerOnAxis(id)` | `position[0] = 0, position[2] = 0` |
| Stack Above | `stackAbove(id, targetId)` | Bottom of shape flush with top of target |

**Group assignment:** A `<select>` listing all groups. Changing the value calls `assignShapeToGroup`, which atomically removes the shape from its current group and adds it to the chosen one. Selecting "— Ungrouped —" passes `null`, removing it from all groups.

**Mass field:** Optional `number | null`. Empty input stores `null`. No unit conversion — assumed kg.

### Risks

- **State update during render in `NumField`.** The `setLocal` call inside the render function body is an anti-pattern and may produce React warnings in future versions or strict mode. Replacing with a `useEffect` keyed on `value` would be the correct approach.
- **Stack Above uses label text in dropdown.** If two shapes have identical labels, the user cannot distinguish them in the dropdown.
- **No position bounds checking.** Shapes can be positioned outside the fairing or below the floor (Y < 0). The interference indicator will show this as red, but nothing prevents it.

---

## 17. UI — `src/components/UI/ProjectModal.tsx`

**Purpose:** Full-screen modal overlay for project management: save-as, load, delete, JSON export, JSON import, and new project.

**External dependencies:** React, `useStore`, `useProjectStore`, all `projectStorage` functions, `FairingConfig` type.

### Key event handlers

| Handler | Action |
|---|---|
| `handleSave` | Calls `saveProject` with the current store state; updates `currentProjectId/Name`; triggers 2-second "✓ Saved" feedback |
| `handleLoad` | Calls `useStore.setState` with the project's full state; deselects; closes modal |
| `handleDelete` | `window.confirm` → `deleteProject` → refreshes list; clears current project ID if deleted |
| `handleExport` | Calls `exportProjectFile` (triggers browser download) |
| `handleImport` | Reads file, calls `importProjectFile`, loads result, saves to localStorage |
| `handleNew` | `window.confirm` → resets store to `RESET_FAIRING`, empty shapes/groups; clears current project |

### Hardcoded default

`RESET_FAIRING` (lines 14–26) is a copy of the Falcon 9 5.2m profile also defined as `DEFAULT_FAIRING` in `useStore.ts`. These must be kept manually in sync.

### Risks

- **Project list initialised once on mount.** `useState(() => getProjects()...)` reads localStorage once when the modal opens. Saves made from another browser tab between opens are not reflected. A `refreshProjects()` call in `handleSave` and `handleImport` mitigates this for in-modal actions, but `handleLoad` closes the modal without refreshing, and a project saved externally before `handleLoad` was called might be missed.
- **`handleLoad` replaces the entire store synchronously.** If a large project is loaded, the Three.js scene will try to recreate all geometries in the same render cycle, which could cause a frame drop.
- **Import validation is minimal.** Only `data.fairing` existence and `Array.isArray(data.shapes)` are checked. Shapes with invalid or missing fields will be passed through `normalise` and could cause downstream runtime errors.
- **`autoFocus` on name input fires every time the modal opens.** This moves keyboard focus away from whatever the user was interacting with, which may be surprising.

---

## 18. UI — `src/components/UI/CadImportModal.tsx`

**Purpose:** Self-contained CAD file import flow. Triggers a hidden file picker; parses the selected file; on success shows a confirmation dialog with bounding box preview and axis-up selector; on error shows a diagnostic message with suggested remediation.

**External dependencies:** React, `cadParser` utilities, `useStore`.

### State machine: `CadImporter`

```
idle → parsing → result (show ResultModal)
              ↘ error (show ErrorModal)
```

`parsing` state is indicated by the button label "Parsing…" and a `disabled` attribute.

### `ResultModal`

Shows raw extents in the file's native unit, an axis-up radio selector (Y-up vs Z-up), converted bounding box dimensions in metres, a size warning if dimensions are implausible (> 100 m or < 0.001 m), and a shape label input (defaults to filename without extension).

On "Add to Scene":
1. Calls `addShape('box')` (store action).
2. Reads `selectedId` from the store to get the new shape's ID.
3. Calls `updateShape` with the computed dimensions and floor-centred Y position (`height / 2`).

This two-step pattern (add then update) is required because `addShape` does not return the new ID. There is a theoretical race where another shape could be added between the two calls, but because this is all synchronous React code there is no actual race.

### `ErrorModal`

Renders type-specific guidance:

| Error type | Message |
|---|---|
| `'sldprt'` | Explains OLE2 proprietary format; gives SolidWorks export steps |
| `'not_step'` | Reports missing `ISO-10303-21` header |
| `'no_geometry'` | Reports zero `CARTESIAN_POINT` matches |
| `'unknown'` | Generic error |

### Risks

- **The two-step add-then-update.** If `addShape` fails for any reason (e.g., store middleware rejection), the subsequent `updateShape` targets a `null` ID and does nothing silently.
- **Bounding box placed at origin.** Shapes are always placed at `[0, height/2, 0]` — centred on the fairing axis on the floor. If the user imports multiple CAD files, each will stack at the same position and the later ones will overwrite the earlier in the visual.
- **Axis-up is not saved with the shape.** The axis-up selection is purely for the import dialog. The resulting box has no metadata indicating whether its dimensions came from a Y-up or Z-up model.

---

## 19. Stylesheet — `src/index.css`

**Purpose:** All application styling in a single file. Uses CSS custom properties for theming. No CSS modules, no preprocessor, no utility framework.

### Colour tokens (`:root`)

| Variable | Value | Usage |
|---|---|---|
| `--bg` | `#0d1117` | Page background |
| `--panel` | `#161b22` | Sidebar panel background |
| `--panel-alt` | `#1e2430` | Input fields, alternating rows |
| `--border` | `#30363d` | All borders |
| `--text` | `#c9d1d9` | Primary text |
| `--text-muted` | `#8b949e` | Labels, secondary text |
| `--accent` | `#58a6ff` | Focus rings, active states, links |
| `--danger` | `#f85149` | Delete buttons, outside-fairing badges |
| `--success` | `#3fb950` | "All inside" badge |
| `--warning` | `#d29922` | Unit-detection warnings, dirty dot pulse |

### Layout classes

`app` → flex column filling `100vh`. `workspace` → flex row. `left-panel` (260 px fixed) · `viewport` (flex-grow) · `right-panel` (280 px fixed). `header` (48 px fixed height).

### Risks

- **Single global stylesheet.** All classes are global. A class name collision between components (e.g., both using a `.group-header` class in different contexts) would cause unintended styling. This has not caused issues yet given the small component count.
- **No dark/light mode toggle.** The dark palette is hardcoded into `:root`. Users cannot switch themes without overriding CSS variables in browser devtools.

---

## 20. Data file — `integration_configs.fvp.json`

**Purpose:** Pre-built template project demonstrating five dual-satellite integration configurations, one per satellite model (Whitney, ICEYE Gen2, Synspective StriX, AxelSpace GRUS-1, PlanetLabs SkySat-C). Each configuration follows the stack pattern: Payload Adapter (frustum) → Separation System (cylinder) → Satellite (box) → Separation System (cylinder) → Satellite (box, same model).

**Format:** Conforms to `StoredProject` interface. Can be imported via Projects → Import JSON.

**Shape dimensions (satellite boxes):**

| Satellite | Width (m) | Height/vertical (m) | Depth (m) |
|---|---|---|---|
| Capella Whitney | 0.80 | 0.60 | 0.80 |
| ICEYE Gen2 | 0.60 | 0.90 | 0.40 |
| Synspective StriX | 0.80 | 0.90 | 0.80 |
| AxelSpace GRUS-1 | 0.60 | 0.80 | 0.60 |
| PlanetLabs SkySat-C | 0.60 | 0.80 | 0.60 |

Common hardware: Frustum — 0.6 m bottom radius, 0.3 m top radius, 0.2 m height. Separation cylinders — 0.3 m radius, 0.1 m height.

**Fairing:** Falcon 9 5.2m placeholder profile. Users should copy their actual profile via Fairing panel → "Copy profile from saved project" after import.

**Group visibility:** Only "Dual Whitney" is `visible: true` on load; the remaining four groups are hidden, allowing one-at-a-time comparison.

---

## 21. CI/CD — `.github/workflows/deploy.yml`

**Purpose:** Automated deployment to GitHub Pages on every push to `main`.

**Trigger:** `push` to `main` branch, or manual `workflow_dispatch`.

**Jobs:**

| Job | Steps |
|---|---|
| `build` | checkout → Node 20 + npm cache → `npm ci` → `npm run build` (with `VITE_BASE=/fairing-volume-planner/`) → upload Pages artifact from `dist/` |
| `deploy` | Deploys the uploaded artifact to the GitHub Pages environment |

**Concurrency:** `cancel-in-progress: true` within the `pages` group — a rapid second push cancels the in-flight first build.

**Permissions:** `pages: write`, `id-token: write` (required for OIDC-based Pages deployment).

**Risks:**
- `VITE_BASE` is hardcoded to `/fairing-volume-planner/`. Renaming the repository without updating this value will break all asset loading on the deployed site.
- `npm ci` installs exact versions from `package-lock.json`. This is correct for reproducibility but means security patches in dependencies require a manual `npm update` + commit.
- The workflow does not run any type-checking or tests before deploying. A TypeScript error introduced locally would only surface if the developer runs `tsc --noEmit` manually.

---

## 22. Dependency summary

### Runtime dependencies

| Package | Version | Role | Notes |
|---|---|---|---|
| `react` | ^18.3.1 | UI framework | StrictMode enabled in dev |
| `react-dom` | ^18.3.1 | DOM renderer | |
| `three` | ^0.170.0 | 3D rendering engine | LatheGeometry, CylinderGeometry, BoxGeometry, LatheGeometry, material system |
| `@react-three/fiber` | ^8.17.10 | React bindings for Three.js | Canvas, useThree, ThreeEvent |
| `@react-three/drei` | ^9.117.3 | Three.js helpers | OrbitControls, TransformControls, Grid |
| `zustand` | ^5.0.2 | State management | Two stores; subscribe + getState used outside React components |

### Dev dependencies

| Package | Role |
|---|---|
| `vite` + `@vitejs/plugin-react` | Build tool + React HMR / Fast Refresh |
| `typescript` | Type checking only (`noEmit: true`) |
| `@types/react`, `@types/react-dom`, `@types/three` | Type stubs |

### Notable absences

- **No router.** Single page, no URL-based navigation.
- **No test framework.** No unit or integration tests exist.
- **No state persistence library.** Persistence is hand-rolled against `localStorage`.
- **No form validation library.** All numeric input validation is inline.
- **No error boundary.** An unhandled render error in any component will crash the entire app to a blank screen.
