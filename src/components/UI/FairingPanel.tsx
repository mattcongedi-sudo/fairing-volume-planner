import { useState, useEffect, useRef } from 'react';
import { useStore } from '../../store/useStore';
import { FairingPoint } from '../../types';
import { getProjects } from '../../utils/projectStorage';

function PointRow({
  point,
  index,
  canDelete,
  onChange,
  onDelete,
}: {
  point: FairingPoint;
  index: number;
  canDelete: boolean;
  onChange: (index: number, field: 'height' | 'radius', value: number) => void;
  onDelete: (index: number) => void;
}) {
  const [localH, setLocalH] = useState(String(point.height));
  const [localR, setLocalR] = useState(String(point.radius));

  // Sync local inputs when the store value changes externally (project load,
  // point re-sort after height edit, etc.). Safe during user editing because
  // the store only changes on commit (blur/Enter), not on each keystroke.
  useEffect(() => { setLocalH(String(point.height)); }, [point.height]);
  useEffect(() => { setLocalR(String(point.radius)); }, [point.radius]);

  const commitH = () => {
    const v = parseFloat(localH);
    if (!isNaN(v) && v >= 0) onChange(index, 'height', v);
    else setLocalH(String(point.height));
  };

  const commitR = () => {
    const v = parseFloat(localR);
    if (!isNaN(v) && v >= 0) onChange(index, 'radius', v);
    else setLocalR(String(point.radius));
  };

  return (
    <tr className="point-row">
      <td>
        <input
          type="number"
          className="num-input"
          value={localH}
          min="0"
          step="0.1"
          onChange={(e) => setLocalH(e.target.value)}
          onBlur={commitH}
          onKeyDown={(e) => e.key === 'Enter' && commitH()}
        />
      </td>
      <td>
        <input
          type="number"
          className="num-input"
          value={localR}
          min="0"
          step="0.05"
          onChange={(e) => setLocalR(e.target.value)}
          onBlur={commitR}
          onKeyDown={(e) => e.key === 'Enter' && commitR()}
        />
      </td>
      <td>
        {canDelete && (
          <button className="btn-icon danger" onClick={() => onDelete(index)} title="Remove point">
            ×
          </button>
        )}
      </td>
    </tr>
  );
}

export default function FairingPanel() {
  const fairing = useStore((s) => s.fairing);
  const { updateFairingField, updateFairingPoint, addFairingPoint, removeFairingPoint } =
    useStore();

  const copySelectRef = useRef<HTMLSelectElement>(null);

  const handleCopyProfile = (projectId: string) => {
    const project = getProjects().find((p) => p.id === projectId);
    if (project) updateFairingField({ points: project.fairing.points });
    if (copySelectRef.current) copySelectRef.current.value = '';
  };

  return (
    <div className="panel-section">
      <div className="panel-title">Fairing</div>

      <div className="field-group">
        <label className="field-label">Name</label>
        <input
          className="text-input"
          value={fairing.name}
          onChange={(e) => updateFairingField({ name: e.target.value })}
        />
      </div>

      <div className="section-subtitle">Inner Profile</div>
      <select
        ref={copySelectRef}
        className="select-input"
        defaultValue=""
        style={{ marginBottom: 8 }}
        onChange={(e) => { if (e.target.value) handleCopyProfile(e.target.value); }}
      >
        <option value="">Copy profile from saved project…</option>
        {getProjects().map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
      </select>
      <table className="profile-table">
        <thead>
          <tr>
            <th>Height (m)</th>
            <th>Radius (m)</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {fairing.points.map((pt, i) => (
            <PointRow
              key={i}
              point={pt}
              index={i}
              canDelete={fairing.points.length > 2}
              onChange={(idx, field, val) => updateFairingPoint(idx, { [field]: val })}
              onDelete={removeFairingPoint}
            />
          ))}
        </tbody>
      </table>
      <button className="btn-secondary full-width" onClick={addFairingPoint}>
        + Add Point
      </button>

      <div className="section-subtitle" style={{ marginTop: 16 }}>Options</div>
      <div className="field-row">
        <label className="field-label">Wall thickness</label>
        <input
          type="number"
          className="num-input"
          value={fairing.wallThickness}
          min="0.01"
          step="0.01"
          onChange={(e) => updateFairingField({ wallThickness: parseFloat(e.target.value) })}
        />
        <span className="unit">m</span>
      </div>
      <div className="field-row">
        <label className="field-label">Smoothness</label>
        <input
          type="number"
          className="num-input"
          value={fairing.segments}
          min="8"
          max="128"
          step="8"
          onChange={(e) => updateFairingField({ segments: parseInt(e.target.value) })}
        />
      </div>
      <div className="field-row">
        <label className="field-label">Visible</label>
        <input
          type="checkbox"
          checked={fairing.visible}
          onChange={(e) => updateFairingField({ visible: e.target.checked })}
        />
      </div>
    </div>
  );
}
