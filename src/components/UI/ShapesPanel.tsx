import { useState } from 'react';
import { useStore } from '../../store/useStore';
import { isShapeInsideFairing } from '../../utils/fairingUtils';
import { CadImporter } from './CadImportModal';
import { SceneShape, ShapeGroup } from '../../types';

// ── Eye icon ──────────────────────────────────────────────────────────────────

function EyeBtn({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      className={`btn-eye${visible ? '' : ' eye-off'}`}
      title={visible ? 'Hide' : 'Show'}
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
    >
      {visible ? (
        <svg width="15" height="10" viewBox="0 0 15 10" fill="none">
          <path d="M1 5C1 5 3.5 1 7.5 1S14 5 14 5s-2.5 4-6.5 4S1 5 1 5z"
            stroke="currentColor" strokeWidth="1.2" />
          <circle cx="7.5" cy="5" r="2" fill="currentColor" />
        </svg>
      ) : (
        <svg width="15" height="10" viewBox="0 0 15 10" fill="none">
          <path d="M1 5C1 5 3.5 1 7.5 1S14 5 14 5s-2.5 4-6.5 4S1 5 1 5z"
            stroke="currentColor" strokeWidth="1.2" opacity="0.3" />
          <circle cx="7.5" cy="5" r="2" fill="currentColor" opacity="0.3" />
          <line x1="2" y1="9.5" x2="13" y2="0.5" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      )}
    </button>
  );
}

// ── Individual shape row ──────────────────────────────────────────────────────

function ShapeRow({
  shape,
  isSelected,
  isOutside,
  groupHidden = false,
}: {
  shape: SceneShape;
  isSelected: boolean;
  isOutside: boolean;
  groupHidden?: boolean;
}) {
  const { removeShape, duplicateShape, selectShape, toggleShapeVisible } = useStore();
  const dimmed = !shape.visible || groupHidden;

  return (
    <div
      className={`shape-item${isSelected ? ' selected' : ''}${dimmed ? ' shape-dimmed' : ''}`}
      onClick={() => selectShape(shape.id)}
    >
      <span
        className="shape-color-dot"
        style={{ background: isOutside ? '#ff4444' : shape.color, opacity: dimmed ? 0.4 : 1 }}
      />
      <span className="shape-label">{shape.label}</span>
      <span className="shape-type-tag">{shape.type}</span>
      <EyeBtn visible={shape.visible} onToggle={() => toggleShapeVisible(shape.id)} />
      <div className="shape-actions">
        <button className="btn-icon" title="Duplicate"
          onClick={(e) => { e.stopPropagation(); duplicateShape(shape.id); }}>⧉</button>
        <button className="btn-icon danger" title="Delete"
          onClick={(e) => { e.stopPropagation(); removeShape(shape.id); }}>×</button>
      </div>
    </div>
  );
}

// ── Group section ─────────────────────────────────────────────────────────────

function GroupSection({
  group,
  memberShapes,
  selectedId,
  outsideIds,
}: {
  group: ShapeGroup;
  memberShapes: SceneShape[];
  selectedId: string | null;
  outsideIds: Set<string>;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(group.name);
  const { renameGroup, removeGroup, toggleGroupVisible } = useStore();

  const commitName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) renameGroup(group.id, trimmed);
    else setNameInput(group.name);
    setEditing(false);
  };

  const handleRemove = () => {
    const msg = memberShapes.length > 0
      ? `Remove group "${group.name}"? The ${memberShapes.length} shape(s) will become ungrouped.`
      : `Remove empty group "${group.name}"?`;
    if (!confirm(msg)) return;
    removeGroup(group.id);
  };

  return (
    <div className={`group-block${!group.visible ? ' group-block-hidden' : ''}`}>
      {/* Header */}
      <div className="group-header">
        <button className="group-chevron" onClick={() => setCollapsed((c) => !c)}>
          {collapsed ? '▶' : '▼'}
        </button>

        {editing ? (
          <input
            className="group-name-input"
            value={nameInput}
            autoFocus
            onChange={(e) => setNameInput(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') { setNameInput(group.name); setEditing(false); }
            }}
          />
        ) : (
          <span
            className="group-name"
            onDoubleClick={() => { setNameInput(group.name); setEditing(true); }}
            title="Double-click to rename"
          >
            {group.name}
          </span>
        )}

        <span className="group-count">{memberShapes.length}</span>
        <EyeBtn visible={group.visible} onToggle={() => toggleGroupVisible(group.id)} />
        <button className="btn-icon danger" onClick={handleRemove} title="Remove group">×</button>
      </div>

      {/* Member shapes */}
      {!collapsed && (
        <div className="group-body">
          {memberShapes.length === 0 ? (
            <div className="group-empty">Assign shapes via Properties panel</div>
          ) : (
            memberShapes.map((sh) => (
              <ShapeRow
                key={sh.id}
                shape={sh}
                isSelected={sh.id === selectedId}
                isOutside={outsideIds.has(sh.id)}
                groupHidden={!group.visible}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export default function ShapesPanel() {
  const shapes = useStore((s) => s.shapes);
  const groups = useStore((s) => s.groups);
  const selectedId = useStore((s) => s.selectedId);
  const fairingPoints = useStore((s) => s.fairing.points);
  const { addShape, addGroup } = useStore();

  const outsideIds = new Set(
    shapes.filter((s) => !isShapeInsideFairing(s, fairingPoints)).map((s) => s.id)
  );

  const groupedIds = new Set(groups.flatMap((g) => g.shapeIds));
  const ungrouped = shapes.filter((s) => !groupedIds.has(s.id));

  return (
    <div className="panel-section">
      <div className="panel-title">Shapes &amp; Groups</div>

      {/* Add shape buttons */}
      <div className="btn-row">
        <button className="btn-primary half" onClick={() => addShape('box')}>+ Box</button>
        <button className="btn-primary half" onClick={() => addShape('cylinder')}>+ Cylinder</button>
      </div>
      <div className="btn-row">
        <button className="btn-primary full-btn" onClick={() => addShape('frustum')}>
          + Frustum (payload adapter)
        </button>
      </div>
      <CadImporter />

      {/* New group */}
      <button
        className="btn-secondary full-width"
        style={{ marginTop: 8 }}
        onClick={() => addGroup()}
      >
        + New Integration Config
      </button>

      {/* Status bar */}
      {shapes.length > 0 && (
        <div className="status-bar" style={{ marginTop: 8 }}>
          {shapes.length} shape{shapes.length !== 1 ? 's' : ''}
          {outsideIds.size > 0 && (
            <span className="badge danger">{outsideIds.size} outside fairing</span>
          )}
          {outsideIds.size === 0 && <span className="badge success">all inside</span>}
        </div>
      )}

      {shapes.length === 0 && groups.length === 0 && (
        <div className="empty-hint">Add a shape above or import a CAD file.</div>
      )}

      {/* Groups */}
      {groups.map((group) => {
        const memberShapes = group.shapeIds
          .map((id) => shapes.find((s) => s.id === id))
          .filter((s): s is SceneShape => s !== undefined);
        return (
          <GroupSection
            key={group.id}
            group={group}
            memberShapes={memberShapes}
            selectedId={selectedId}
            outsideIds={outsideIds}
          />
        );
      })}

      {/* Ungrouped shapes */}
      {ungrouped.length > 0 && (
        <div style={{ marginTop: groups.length > 0 ? 10 : 6 }}>
          {groups.length > 0 && (
            <div className="ungrouped-label">Ungrouped</div>
          )}
          {ungrouped.map((shape) => (
            <ShapeRow
              key={shape.id}
              shape={shape}
              isSelected={shape.id === selectedId}
              isOutside={outsideIds.has(shape.id)}
            />
          ))}
        </div>
      )}

      {/* Empty groups hint */}
      {shapes.length === 0 && groups.length > 0 && (
        <div className="empty-hint" style={{ marginTop: 8 }}>
          Add shapes above, then assign them to groups via the Properties panel.
        </div>
      )}
    </div>
  );
}
