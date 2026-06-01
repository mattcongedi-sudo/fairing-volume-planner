import { FairingConfig, SceneShape, ShapeGroup } from '../types';

const PROJECTS_KEY = 'fairing_tool_projects';
const AUTOSAVE_KEY = 'fairing_tool_autosave';

export interface StoredProject {
  id: string;
  name: string;
  savedAt: string;
  fairing: FairingConfig;
  shapes: SceneShape[];
  groups: ShapeGroup[];
}

/** Normalise a raw loaded object into a full StoredProject, filling in fields
 *  missing from older saves for backward compatibility. */
function normalise(raw: Partial<StoredProject> & { fairing: FairingConfig; shapes: SceneShape[] }): StoredProject {
  return {
    id: raw.id ?? `proj_${Date.now()}`,
    name: raw.name ?? 'Untitled',
    savedAt: raw.savedAt ?? new Date().toISOString(),
    fairing: raw.fairing,
    shapes: (raw.shapes as any[]).map((s): SceneShape => ({ ...s, visible: s.visible ?? true })),
    groups: raw.groups ?? [],
  };
}

export function getProjects(): StoredProject[] {
  try {
    const raw: any[] = JSON.parse(localStorage.getItem(PROJECTS_KEY) ?? '[]');
    return raw.map((r) => normalise(r));
  } catch {
    return [];
  }
}

export function saveProject(
  name: string,
  fairing: FairingConfig,
  shapes: SceneShape[],
  groups: ShapeGroup[],
  existingId?: string
): StoredProject {
  const projects = getProjects();
  const id = existingId ?? `proj_${Date.now()}`;
  const project: StoredProject = { id, name, savedAt: new Date().toISOString(), fairing, shapes, groups };
  const rest = projects.filter((p) => p.id !== id);
  localStorage.setItem(PROJECTS_KEY, JSON.stringify([...rest, project]));
  return project;
}

export function deleteProject(id: string): void {
  const updated = getProjects().filter((p) => p.id !== id);
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(updated));
}

export function loadAutosave(): { fairing: FairingConfig; shapes: SceneShape[]; groups: ShapeGroup[] } | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.fairing || !Array.isArray(parsed?.shapes)) return null;
    return {
      fairing: parsed.fairing,
      shapes: (parsed.shapes as any[]).map((s): SceneShape => ({ ...s, visible: s.visible ?? true })),
      groups: parsed.groups ?? [],
    };
  } catch {
    return null;
  }
}

export function saveAutosave(fairing: FairingConfig, shapes: SceneShape[], groups: ShapeGroup[]): void {
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ fairing, shapes, groups }));
  } catch {}
}

export function exportProjectFile(
  name: string,
  fairing: FairingConfig,
  shapes: SceneShape[],
  groups: ShapeGroup[]
): void {
  const data: StoredProject = { id: `export_${Date.now()}`, name, savedAt: new Date().toISOString(), fairing, shapes, groups };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_')}.fvp.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importProjectFile(file: File): Promise<StoredProject | null> {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data.fairing || !Array.isArray(data.shapes)) return null;
    return normalise(data);
  } catch {
    return null;
  }
}
