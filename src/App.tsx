import { useEffect } from 'react';
import Scene from './components/Scene';
import FairingPanel from './components/UI/FairingPanel';
import ShapesPanel from './components/UI/ShapesPanel';
import PropertiesPanel from './components/UI/PropertiesPanel';
import ProjectModal from './components/UI/ProjectModal';
import { useStore } from './store/useStore';
import { useProjectStore } from './store/useProjectStore';
import {
  loadAutosave,
  saveAutosave,
  saveProject,
  getProjects,
} from './utils/projectStorage';

// ── Project header controls ─────────────────────────────────────────────────

function ProjectControls() {
  const { currentProjectId, currentProjectName, isDirty, savedFeedback, setShowModal, setCurrentProject, setSavedFeedback } =
    useProjectStore();

  const handleSave = () => {
    const name = currentProjectName.trim();
    if (!name) { setShowModal(true); return; }
    const { fairing, shapes, groups } = useStore.getState();
    const project = saveProject(name, fairing, shapes, groups, currentProjectId ?? undefined);
    setCurrentProject(project.id, project.name);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  return (
    <div className="project-controls">
      <div className="project-name-wrapper">
        <span className="project-name-text">
          {currentProjectName || 'Untitled Project'}
        </span>
        {isDirty && !savedFeedback && <span className="dirty-dot" title="Unsaved changes" />}
        {savedFeedback && <span className="saved-flash">✓</span>}
      </div>
      <button className="btn-tool" onClick={handleSave} title="Save project (Ctrl+S)">
        Save
      </button>
      <button className="btn-tool" onClick={() => setShowModal(true)} title="Open, import or manage projects">
        Projects
      </button>
    </div>
  );
}

// ── Header ──────────────────────────────────────────────────────────────────

function Header() {
  const transformMode = useStore((s) => s.transformMode);
  const gridSnap = useStore((s) => s.gridSnap);
  const gridSize = useStore((s) => s.gridSize);
  const { setTransformMode, setGridSnap, setGridSize, setCameraPreset } = useStore();

  return (
    <header className="header">
      <div className="header-brand">
        <svg width="22" height="22" viewBox="0 0 22 22" fill="none" style={{ marginRight: 8 }}>
          <ellipse cx="11" cy="11" rx="7" ry="10" stroke="#4a9eff" strokeWidth="1.5" fill="none" />
          <line x1="11" y1="1" x2="11" y2="21" stroke="#4a9eff" strokeWidth="1" />
          <ellipse cx="11" cy="11" rx="7" ry="10" stroke="#4a9eff" strokeWidth="0.5" fill="none" transform="rotate(60 11 11)" opacity="0.4" />
        </svg>
        <span className="header-title">Fairing Volume Planner</span>
      </div>

      <div className="header-divider" />
      <ProjectControls />
      <div className="header-divider" />

      <div className="header-tools">
        <div className="tool-group">
          <button
            className={`btn-tool ${transformMode === 'translate' ? 'active' : ''}`}
            onClick={() => setTransformMode('translate')}
            title="Translate (T)"
          >
            ↔ Translate
          </button>
          <button
            className={`btn-tool ${transformMode === 'rotate' ? 'active' : ''}`}
            onClick={() => setTransformMode('rotate')}
            title="Rotate (R)"
          >
            ↻ Rotate
          </button>
        </div>

        <div className="tool-group">
          <label className="snap-label">
            <input
              type="checkbox"
              checked={gridSnap}
              onChange={(e) => setGridSnap(e.target.checked)}
            />
            Grid
          </label>
          <input
            type="number"
            className="num-input small"
            value={gridSize}
            min={0.01}
            max={2}
            step={0.05}
            disabled={!gridSnap}
            onChange={(e) => setGridSize(parseFloat(e.target.value))}
            style={{ width: 56 }}
          />
          <span className="unit">m</span>
        </div>

        <div className="tool-group">
          <span className="tool-group-label">View</span>
          {(['iso', 'front', 'side', 'top'] as const).map((v) => (
            <button key={v} className="btn-tool" onClick={() => setCameraPreset(v)}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

// ── Root app ─────────────────────────────────────────────────────────────────

export default function App() {
  const selectedId = useStore((s) => s.selectedId);
  const { setTransformMode, snapToFloor, removeShape, selectShape } = useStore();
  const { setCurrentProject, setDirty, setShowModal, setSavedFeedback, currentProjectId } =
    useProjectStore();

  // ── On mount: restore autosave on hard refresh, save initial state as named project ──
  useEffect(() => {
    // If the store is at defaults (browser was refreshed), restore from autosave
    const storeState = useStore.getState();
    if (storeState.shapes.length === 0) {
      const autosaved = loadAutosave();
      if (autosaved) {
        useStore.setState({ fairing: autosaved.fairing, shapes: autosaved.shapes, groups: autosaved.groups });
      }
    }

    // Save the user's current work as "Payload Fairing 1.5m" if not already done
    const TARGET = 'Payload Fairing 1.5m';
    const existing = getProjects().find((p) => p.name === TARGET);
    if (!existing) {
      const { fairing, shapes, groups } = useStore.getState();
      const project = saveProject(TARGET, fairing, shapes, groups);
      setCurrentProject(project.id, project.name);
    } else {
      setCurrentProject(existing.id, existing.name);
    }

    // Persist immediately regardless
    const { fairing, shapes, groups } = useStore.getState();
    saveAutosave(fairing, shapes, groups);

    // ── Autosave subscription (debounced) ──
    let timer: ReturnType<typeof setTimeout>;
    const unsub = useStore.subscribe((state, prev) => {
      if (state.fairing !== prev.fairing || state.shapes !== prev.shapes || state.groups !== prev.groups) {
        setDirty(true);
        clearTimeout(timer);
        timer = setTimeout(() => saveAutosave(state.fairing, state.shapes, state.groups), 800);
      }
    });

    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Ctrl+S quick save ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;

      if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        const { currentProjectName } = useProjectStore.getState();
        if (currentProjectName.trim()) {
          const { fairing, shapes, groups } = useStore.getState();
          const { currentProjectId } = useProjectStore.getState();
          const project = saveProject(currentProjectName.trim(), fairing, shapes, groups, currentProjectId ?? undefined);
          setCurrentProject(project.id, project.name);
          setSavedFeedback(true);
          setTimeout(() => setSavedFeedback(false), 2000);
        } else {
          setShowModal(true);
        }
        return;
      }

      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      switch (e.key) {
        case 't': case 'T': setTransformMode('translate'); break;
        case 'r': case 'R': setTransformMode('rotate'); break;
        case 'f': case 'F': if (selectedId) snapToFloor(selectedId); break;
        case 'Delete': case 'Backspace': if (selectedId) removeShape(selectedId); break;
        case 'Escape': selectShape(null); break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId, setTransformMode, snapToFloor, removeShape, selectShape,
      setCurrentProject, setShowModal, setSavedFeedback]);

  const showModal = useProjectStore((s) => s.showModal);

  return (
    <div className="app">
      <Header />
      <div className="workspace">
        <aside className="left-panel">
          <FairingPanel />
        </aside>

        <main className="viewport">
          <Scene />
          <div className="viewport-hint">
            Click shape to select · Drag gizmo to move · Scroll to zoom · Right-drag to pan
          </div>
        </main>

        <aside className="right-panel">
          <ShapesPanel />
          <PropertiesPanel />
        </aside>
      </div>

      {showModal && <ProjectModal />}
    </div>
  );
}
