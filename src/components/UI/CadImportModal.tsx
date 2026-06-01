import { useRef, useState } from 'react';
import { parseCADFile, resolveBoxDimensions, ParsedCAD, ParseError } from '../../utils/cadParser';
import { useStore } from '../../store/useStore';

// ── Result modal ─────────────────────────────────────────────────────────────

function ResultModal({
  parsed,
  onClose,
}: {
  parsed: ParsedCAD;
  onClose: () => void;
}) {
  const [axisUp, setAxisUp] = useState<'Y' | 'Z'>('Y');
  const [label, setLabel] = useState(() => parsed.filename.replace(/\.[^.]+$/, ''));

  const { width, height, depth } = resolveBoxDimensions(parsed, axisUp);

  const fmt = (v: number) => v.toFixed(4);
  const fmtRaw = (v: number) =>
    Math.abs(v) >= 1000 ? v.toExponential(3) : v.toFixed(3);

  const totalSizeM = Math.max(width, height, depth);
  const sizeWarning =
    totalSizeM > 100
      ? 'Dimensions seem very large — verify the detected unit is correct.'
      : totalSizeM < 0.001
      ? 'Dimensions seem very small — verify the detected unit is correct.'
      : null;

  const handleAdd = () => {
    const { addShape, updateShape, selectShape } = useStore.getState();
    addShape('box');
    const newId = useStore.getState().selectedId;
    if (!newId) return;
    updateShape(newId, {
      label: label.trim() || parsed.filename,
      dimensions: { width, height, depth },
      position: [0, height / 2, 0],
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal cad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Import CAD — Bounding Box</span>
          <button className="btn-icon" style={{ fontSize: 20 }} onClick={onClose}>
            ×
          </button>
        </div>

        <div className="modal-body">
          {/* File info */}
          <div className="modal-section">
            <div className="cad-file-row">
              <span className="cad-filename">{parsed.filename}</span>
              <span className="cad-meta">
                {parsed.pointCount.toLocaleString()} geometry points · unit: {parsed.unit}
              </span>
            </div>
          </div>

          {/* Raw extents */}
          <div className="modal-section">
            <div className="modal-section-label">Raw Extents (in {parsed.unit.split(' ')[0]})</div>
            <div className="cad-extents-grid">
              {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                <div key={axis} className="cad-extent-cell">
                  <span className="cad-axis-label">{axis}</span>
                  <span className="cad-extent-value">{fmtRaw(parsed.rawSize[i])}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Axis-up selector */}
          <div className="modal-section">
            <div className="modal-section-label">Model "Up" Axis</div>
            <div className="cad-radio-group">
              {([
                ['Y', 'Y-up — SolidWorks, Fusion 360, Rhino'],
                ['Z', 'Z-up — CATIA, Blender, ISO aerospace'],
              ] as const).map(([val, lbl]) => (
                <label key={val} className="cad-radio-label">
                  <input
                    type="radio"
                    name="axisUp"
                    value={val}
                    checked={axisUp === val}
                    onChange={() => setAxisUp(val)}
                  />
                  {lbl}
                </label>
              ))}
            </div>
          </div>

          {/* Resulting box in metres */}
          <div className="modal-section">
            <div className="modal-section-label">Bounding Box to Add (metres)</div>
            <div className="cad-box-preview">
              {[
                ['Width (X)', width],
                ['Height (vertical)', height],
                ['Depth (Z)', depth],
              ].map(([name, val]) => (
                <div key={name as string} className="cad-box-row">
                  <span className="cad-box-label">{name as string}</span>
                  <span className="cad-box-value">{fmt(val as number)} m</span>
                </div>
              ))}
            </div>
            {parsed.hasCurvedGeometry && (
              <p className="cad-note">
                Curved surfaces detected — bounding box may be slightly conservative.
              </p>
            )}
            {sizeWarning && <p className="cad-note warning">{sizeWarning}</p>}
          </div>

          {/* Label */}
          <div className="modal-section">
            <div className="modal-section-label">Shape Label</div>
            <input
              className="text-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
              placeholder="Shape name"
            />
          </div>

          {/* Actions */}
          <div className="modal-section" style={{ paddingTop: 0 }}>
            <div className="modal-action-row">
              <button className="btn-secondary modal-btn" onClick={onClose}>
                Cancel
              </button>
              <button className="btn-primary modal-btn" onClick={handleAdd}>
                Add to Scene
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Error modal ───────────────────────────────────────────────────────────────

function ErrorModal({
  error,
  filename,
  onClose,
}: {
  error: ParseError;
  filename: string;
  onClose: () => void;
}) {
  let title = 'Cannot Import This File';
  let body: React.ReactNode;

  if (error.type === 'sldprt') {
    title = 'SolidWorks Part File Not Supported';
    body = (
      <>
        <p className="cad-error-text">
          <strong>.SLDPRT</strong> files use a proprietary binary format that cannot be
          read in the browser. Export your model as a STEP file first:
        </p>
        <ol className="cad-steps">
          <li>Open the file in SolidWorks</li>
          <li>
            File → Save As → <strong>STEP AP214 (*.step)</strong>
          </li>
          <li>Import the exported .step file here</li>
        </ol>
      </>
    );
  } else if (error.type === 'not_step') {
    body = (
      <p className="cad-error-text">
        <strong>{filename}</strong> does not appear to be a valid STEP file (ISO 10303-21 header
        not found). Supported formats: <code>.step</code>, <code>.stp</code>.
      </p>
    );
  } else if (error.type === 'no_geometry') {
    body = (
      <p className="cad-error-text">
        No 3D geometry coordinates were found in <strong>{filename}</strong>. The file may be an
        assembly manifest, a 2D drawing, or use an unsupported STEP schema.
      </p>
    );
  } else {
    body = (
      <p className="cad-error-text">
        An unexpected error occurred while reading <strong>{filename}</strong>.
      </p>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal cad-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{title}</span>
          <button className="btn-icon" style={{ fontSize: 20 }} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">
          <div className="modal-section" style={{ paddingBottom: 8 }}>
            {body}
          </div>
          <div className="modal-section" style={{ paddingTop: 0 }}>
            <button className="btn-primary" onClick={onClose}>
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Public: CadImporter (button + modals) ─────────────────────────────────────

type ImportState =
  | { status: 'idle' }
  | { status: 'parsing' }
  | { status: 'result'; data: ParsedCAD }
  | { status: 'error'; error: ParseError; filename: string };

export function CadImporter() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<ImportState>({ status: 'idle' });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // allow re-selecting same file
    setState({ status: 'parsing' });
    try {
      const data = await parseCADFile(file);
      setState({ status: 'result', data });
    } catch (err) {
      setState({ status: 'error', error: err as ParseError, filename: file.name });
    }
  };

  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".step,.stp,.STEP,.STP,.sldprt,.SLDPRT"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      <button
        className="btn-secondary full-width cad-import-btn"
        disabled={state.status === 'parsing'}
        onClick={() => fileRef.current?.click()}
      >
        {state.status === 'parsing' ? 'Parsing…' : '↑ Import from CAD file (.step / .stp)'}
      </button>

      {state.status === 'result' && (
        <ResultModal parsed={state.data} onClose={() => setState({ status: 'idle' })} />
      )}
      {state.status === 'error' && (
        <ErrorModal
          error={state.error}
          filename={state.filename}
          onClose={() => setState({ status: 'idle' })}
        />
      )}
    </>
  );
}
