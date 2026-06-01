import { useState, useRef } from 'react';
import { useStore } from '../../store/useStore';
import { useProjectStore } from '../../store/useProjectStore';
import {
  getProjects,
  saveProject,
  deleteProject,
  exportProjectFile,
  importProjectFile,
  StoredProject,
} from '../../utils/projectStorage';
import { FairingConfig } from '../../types';

const RESET_FAIRING: FairingConfig = {
  name: 'Falcon 9 5.2m',
  points: [
    { height: 0, radius: 2.3 },
    { height: 5.5, radius: 2.3 },
    { height: 8.5, radius: 1.4 },
    { height: 10.2, radius: 0.5 },
    { height: 11.0, radius: 0.1 },
  ],
  wallThickness: 0.08,
  visible: true,
  segments: 64,
};

export default function ProjectModal() {
  const { showModal, setShowModal, currentProjectId, currentProjectName, setCurrentProject, setSavedFeedback } =
    useProjectStore();

  const [nameInput, setNameInput] = useState(currentProjectName || '');
  const [projects, setProjects] = useState<StoredProject[]>(() =>
    getProjects().sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  );
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const importRef = useRef<HTMLInputElement>(null);

  if (!showModal) return null;

  const refreshProjects = () =>
    setProjects(getProjects().sort((a, b) => b.savedAt.localeCompare(a.savedAt)));

  const handleSave = () => {
    const name = nameInput.trim();
    if (!name) return;
    const { fairing, shapes, groups } = useStore.getState();
    const project = saveProject(name, fairing, shapes, groups, currentProjectId ?? undefined);
    setCurrentProject(project.id, project.name);
    refreshProjects();
    setStatus('saved');
    setSavedFeedback(true);
    setTimeout(() => { setStatus('idle'); setSavedFeedback(false); }, 2000);
  };

  const handleLoad = (project: StoredProject) => {
    useStore.setState({ fairing: project.fairing, shapes: project.shapes, groups: project.groups });
    useStore.getState().selectShape(null);
    setCurrentProject(project.id, project.name);
    setNameInput(project.name);
    setShowModal(false);
  };

  const handleDelete = (id: string) => {
    if (!confirm('Delete this project? This cannot be undone.')) return;
    deleteProject(id);
    refreshProjects();
    if (currentProjectId === id) setCurrentProject(null, '');
  };

  const handleExport = () => {
    const { fairing, shapes, groups } = useStore.getState();
    exportProjectFile(nameInput.trim() || 'untitled', fairing, shapes, groups);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const data = await importProjectFile(file);
    if (!data) { alert('Invalid project file — expected a .fvp.json exported from this tool.'); return; }
    const saved = saveProject(data.name, data.fairing, data.shapes, data.groups);
    useStore.setState({ fairing: data.fairing, shapes: data.shapes, groups: data.groups });
    useStore.getState().selectShape(null);
    setCurrentProject(saved.id, saved.name);
    setNameInput(saved.name);
    refreshProjects();
    setShowModal(false);
    if (importRef.current) importRef.current.value = '';
  };

  const handleNew = () => {
    if (!confirm('Start a new project? Any unsaved changes will be lost.')) return;
    useStore.setState({ fairing: RESET_FAIRING, shapes: [], groups: [] });
    useStore.getState().selectShape(null);
    setCurrentProject(null, '');
    setNameInput('');
    setShowModal(false);
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  };

  return (
    <div className="modal-overlay" onClick={() => setShowModal(false)}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Projects</span>
          <button className="btn-icon" style={{ fontSize: 20 }} onClick={() => setShowModal(false)}>
            ×
          </button>
        </div>

        <div className="modal-body">
          {/* ── Save ── */}
          <div className="modal-section">
            <div className="modal-section-label">Save Current Work</div>
            <div className="modal-save-row">
              <input
                className="text-input"
                placeholder="Project name"
                value={nameInput}
                autoFocus
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave()}
              />
              <button
                className={`btn-primary ${status === 'saved' ? 'saved' : ''}`}
                onClick={handleSave}
                disabled={!nameInput.trim()}
                style={{ flexShrink: 0 }}
              >
                {status === 'saved' ? '✓ Saved' : 'Save'}
              </button>
            </div>
            <div className="modal-action-row">
              <button className="btn-secondary modal-btn" onClick={handleExport}>
                Export JSON…
              </button>
              <label className="btn-secondary modal-btn" style={{ cursor: 'pointer', textAlign: 'center' }}>
                Import JSON…
                <input
                  ref={importRef}
                  type="file"
                  accept=".json"
                  style={{ display: 'none' }}
                  onChange={handleImport}
                />
              </label>
            </div>
          </div>

          {/* ── Saved projects ── */}
          <div className="modal-section">
            <div className="modal-section-label">
              Saved Projects{projects.length > 0 ? ` (${projects.length})` : ''}
            </div>
            {projects.length === 0 && (
              <p className="modal-empty">No saved projects yet.</p>
            )}
            {projects.map((p) => (
              <div
                key={p.id}
                className={`project-list-item ${p.id === currentProjectId ? 'current' : ''}`}
              >
                <div className="project-list-info">
                  <span className="project-list-name">
                    {p.id === currentProjectId && <span className="current-dot" />}
                    {p.name}
                  </span>
                  <span className="project-list-meta">
                    {p.shapes.length} shape{p.shapes.length !== 1 ? 's' : ''} · {formatDate(p.savedAt)}
                  </span>
                </div>
                <div className="project-list-actions">
                  <button
                    className="btn-secondary modal-btn-sm"
                    onClick={() => handleLoad(p)}
                  >
                    Load
                  </button>
                  <button
                    className="btn-icon danger"
                    title="Delete project"
                    onClick={() => handleDelete(p.id)}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* ── New project ── */}
          <div className="modal-section" style={{ paddingTop: 0 }}>
            <button className="btn-secondary modal-btn danger-outline" onClick={handleNew}>
              New Project (clears current work)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
