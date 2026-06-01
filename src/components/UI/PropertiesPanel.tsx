import { useState } from 'react';
import { useStore } from '../../store/useStore';
import { BoxDimensions, CylinderDimensions, FrustumDimensions } from '../../types';

function NumField({
  label,
  value,
  min,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  const [local, setLocal] = useState(String(value));

  const commit = () => {
    const v = parseFloat(local);
    if (!isNaN(v) && (min === undefined || v >= min)) onChange(v);
    else setLocal(String(value));
  };

  // Keep in sync with external updates (e.g., drag)
  if (parseFloat(local) !== value && document.activeElement?.tagName !== 'INPUT') {
    setLocal(String(parseFloat(value.toFixed(3))));
  }

  return (
    <div className="field-row">
      <label className="field-label">{label}</label>
      <input
        type="number"
        className="num-input"
        value={local}
        min={min}
        step={step ?? 0.1}
        onChange={(e) => setLocal(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      {unit && <span className="unit">{unit}</span>}
    </div>
  );
}

export default function PropertiesPanel() {
  const shapes = useStore((s) => s.shapes);
  const groups = useStore((s) => s.groups);
  const selectedId = useStore((s) => s.selectedId);
  const { updateShape, snapToFloor, centerOnAxis, stackAbove, assignShapeToGroup } = useStore();
  const [stackTargetId, setStackTargetId] = useState('');

  const shape = shapes.find((s) => s.id === selectedId);
  if (!shape) return null;

  const otherShapes = shapes.filter((s) => s.id !== shape.id);
  const currentGroupId = groups.find((g) => g.shapeIds.includes(shape.id))?.id ?? '';

  const updatePos = (axis: 0 | 1 | 2, v: number) => {
    const pos = [...shape.position] as [number, number, number];
    pos[axis] = v;
    updateShape(shape.id, { position: pos });
  };

  const updateDim = (key: string, v: number) => {
    updateShape(shape.id, { dimensions: { ...shape.dimensions, [key]: v } });
  };

  const dims = shape.dimensions;
  const isBox = shape.type === 'box';
  const isFrustum = shape.type === 'frustum';

  return (
    <div className="panel-section">
      <div className="panel-title">Properties</div>

      {/* Label */}
      <div className="field-group">
        <label className="field-label">Label</label>
        <input
          className="text-input"
          value={shape.label}
          onChange={(e) => updateShape(shape.id, { label: e.target.value })}
        />
      </div>

      {/* Group assignment */}
      {groups.length > 0 && (
        <>
          <div className="section-subtitle">Integration Config</div>
          <div className="field-row">
            <label className="field-label">Group</label>
            <select
              className="select-input"
              value={currentGroupId}
              onChange={(e) => assignShapeToGroup(shape.id, e.target.value || null)}
            >
              <option value="">— Ungrouped —</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {/* Position */}
      <div className="section-subtitle">Position</div>
      <NumField label="X" value={shape.position[0]} step={0.05} unit="m" onChange={(v) => updatePos(0, v)} />
      <NumField label="Y (height)" value={shape.position[1]} step={0.05} unit="m" onChange={(v) => updatePos(1, v)} />
      <NumField label="Z" value={shape.position[2]} step={0.05} unit="m" onChange={(v) => updatePos(2, v)} />

      {/* Dimensions */}
      <div className="section-subtitle">Dimensions</div>
      {isBox ? (
        <>
          <NumField label="Width" value={(dims as BoxDimensions).width} min={0.01} unit="m" onChange={(v) => updateDim('width', v)} />
          <NumField label="Height" value={(dims as BoxDimensions).height} min={0.01} unit="m" onChange={(v) => updateDim('height', v)} />
          <NumField label="Depth" value={(dims as BoxDimensions).depth} min={0.01} unit="m" onChange={(v) => updateDim('depth', v)} />
        </>
      ) : isFrustum ? (
        <>
          <NumField label="Bottom R" value={(dims as FrustumDimensions).radiusBottom} min={0.01} unit="m" onChange={(v) => updateDim('radiusBottom', v)} />
          <NumField label="Top R" value={(dims as FrustumDimensions).radiusTop} min={0} unit="m" onChange={(v) => updateDim('radiusTop', v)} />
          <NumField label="Height" value={(dims as FrustumDimensions).height} min={0.01} unit="m" onChange={(v) => updateDim('height', v)} />
        </>
      ) : (
        <>
          <NumField label="Radius" value={(dims as CylinderDimensions).radius} min={0.01} unit="m" onChange={(v) => updateDim('radius', v)} />
          <NumField label="Height" value={(dims as CylinderDimensions).height} min={0.01} unit="m" onChange={(v) => updateDim('height', v)} />
        </>
      )}

      {/* Appearance */}
      <div className="section-subtitle">Appearance</div>
      <div className="field-row">
        <label className="field-label">Colour</label>
        <input
          type="color"
          value={shape.color}
          onChange={(e) => updateShape(shape.id, { color: e.target.value })}
          style={{ width: 40, height: 28, cursor: 'pointer', border: 'none', background: 'none' }}
        />
      </div>
      <div className="field-row">
        <label className="field-label">Mass</label>
        <input
          type="number"
          className="num-input"
          value={shape.mass ?? ''}
          min={0}
          placeholder="—"
          onChange={(e) => {
            const v = e.target.value === '' ? null : parseFloat(e.target.value);
            updateShape(shape.id, { mass: v });
          }}
        />
        <span className="unit">kg</span>
      </div>

      {/* Snap actions */}
      <div className="section-subtitle">Snap</div>
      <div className="btn-col">
        <button className="btn-secondary" onClick={() => snapToFloor(shape.id)}>
          Snap to Floor (F)
        </button>
        <button className="btn-secondary" onClick={() => centerOnAxis(shape.id)}>
          Centre on Axis
        </button>
      </div>

      {otherShapes.length > 0 && (
        <div className="stack-row">
          <select
            className="select-input"
            value={stackTargetId}
            onChange={(e) => setStackTargetId(e.target.value)}
          >
            <option value="">— pick shape —</option>
            {otherShapes.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <button
            className="btn-secondary"
            disabled={!stackTargetId}
            onClick={() => {
              if (stackTargetId) stackAbove(shape.id, stackTargetId);
            }}
          >
            Stack Above
          </button>
        </div>
      )}

      {/* Notes */}
      <div className="section-subtitle">Notes</div>
      <textarea
        className="notes-input"
        value={shape.notes}
        rows={3}
        placeholder="Any notes about this volume…"
        onChange={(e) => updateShape(shape.id, { notes: e.target.value })}
      />
    </div>
  );
}
