export interface ParsedCAD {
  filename: string;
  unit: string;
  factor: number; // native unit → metres
  pointCount: number;
  rawSize: [number, number, number]; // native units: [X-extent, Y-extent, Z-extent]
  rawMin: [number, number, number];
  hasCurvedGeometry: boolean;
}

export type ParseError =
  | { type: 'sldprt' }
  | { type: 'not_step' }
  | { type: 'no_geometry' }
  | { type: 'unknown'; message: string };

// ── Unit detection ────────────────────────────────────────────────────────────

function detectUnit(text: string): { label: string; factor: number } {
  if (/SI_UNIT\s*\([^)]*\.MILLI\.\s*,\s*\.METRE\./i.test(text))
    return { label: 'mm', factor: 1e-3 };
  if (/SI_UNIT\s*\([^)]*\.CENTI\.\s*,\s*\.METRE\./i.test(text))
    return { label: 'cm', factor: 1e-2 };
  if (/SI_UNIT\s*\([^)]*\$\s*,\s*\.METRE\./i.test(text))
    return { label: 'm', factor: 1 };
  if (/CONVERSION_BASED_UNIT\s*\(\s*'(?:inch|INCH|IN|in)'/i.test(text))
    return { label: 'in', factor: 0.0254 };
  // Default: millimetres — most common in STEP exports from major CAD tools
  return { label: 'mm (assumed)', factor: 1e-3 };
}

// ── OLE2 / SolidWorks binary detection ────────────────────────────────────────

function isOLE2Binary(bytes: Uint8Array): boolean {
  const SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  return bytes.length >= 8 && SIG.every((b, i) => bytes[i] === b);
}

// ── Main parser ────────────────────────────────────────────────────────────────

export async function parseCADFile(file: File): Promise<ParsedCAD> {
  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer.slice(0, 8));

  // Detect SolidWorks binary (OLE2 Structured Storage)
  if (isOLE2Binary(header) || file.name.toLowerCase().endsWith('.sldprt')) {
    const err: ParseError = { type: 'sldprt' };
    throw err;
  }

  const text = new TextDecoder('utf-8').decode(buffer);

  // Must contain STEP file marker
  if (!text.includes('ISO-10303-21')) {
    const err: ParseError = { type: 'not_step' };
    throw err;
  }

  const { label, factor } = detectUnit(text);

  // Flag the presence of curved geometry (informational)
  const hasCurvedGeometry =
    /\b(?:CIRCLE|CYLINDRICAL_SURFACE|CONICAL_SURFACE|SPHERICAL_SURFACE|TOROIDAL_SURFACE|B_SPLINE_CURVE|B_SPLINE_SURFACE|TRIMMED_CURVE)\b/i.test(
      text
    );

  // ── Extract all 3-coordinate CARTESIAN_POINT entities ─────────────────────
  // Handles:
  //   #1=CARTESIAN_POINT('',(0.,0.,0.));
  //   #1 = CARTESIAN_POINT( 'P1', ( 1.234E+02, -5.6e-01, 0. ) ) ;
  //   Multi-line definitions (whitespace matches \n)
  const NUM = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)';
  const regex = new RegExp(
    `CARTESIAN_POINT\\s*\\(\\s*'[^']*'\\s*,\\s*\\(\\s*${NUM}\\s*,\\s*${NUM}\\s*,\\s*${NUM}\\s*\\)`,
    'gi'
  );

  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  let count = 0;

  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const x = parseFloat(m[1]);
    const y = parseFloat(m[2]);
    const z = parseFloat(m[3]);
    if (isNaN(x) || isNaN(y) || isNaN(z)) continue;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    count++;
  }

  if (count === 0) {
    const err: ParseError = { type: 'no_geometry' };
    throw err;
  }

  return {
    filename: file.name,
    unit: label,
    factor,
    pointCount: count,
    rawSize: [maxX - minX, maxY - minY, maxZ - minZ],
    rawMin: [minX, minY, minZ],
    hasCurvedGeometry,
  };
}

// ── Helpers used by the UI ────────────────────────────────────────────────────

/** Convert raw STEP extents to metres given the axis-up convention. */
export function resolveBoxDimensions(
  parsed: ParsedCAD,
  axisUp: 'Y' | 'Z'
): { width: number; height: number; depth: number } {
  const [sX, sY, sZ] = parsed.rawSize.map((v) => v * parsed.factor);
  if (axisUp === 'Y') {
    return { width: sX, height: sY, depth: sZ };
  } else {
    // Z-up model: STEP Z → tool Y (vertical)
    return { width: sX, height: sZ, depth: sY };
  }
}
