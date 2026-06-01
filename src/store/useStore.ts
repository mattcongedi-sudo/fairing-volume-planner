import { create } from 'zustand';
import { FairingConfig, FairingPoint, SceneShape, ShapeGroup, ShapeType, TransformMode } from '../types';
import { getShapeHalfHeight, getShapeTop } from '../utils/fairingUtils';

const DEFAULT_FAIRING: FairingConfig = {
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

const PALETTE = [
  '#4a9eff', '#ff6b6b', '#51cf66', '#ffd43b',
  '#cc5de8', '#ff922b', '#20c997', '#74c0fc',
  '#f783ac', '#a9e34b',
];

let idCounter = 1;
let groupCounter = 1;

interface State {
  fairing: FairingConfig;
  shapes: SceneShape[];
  groups: ShapeGroup[];
  selectedId: string | null;
  transformMode: TransformMode;
  gridSnap: boolean;
  gridSize: number;
  isDragging: boolean;
  cameraPreset: string | null;

  updateFairingField: (updates: Partial<FairingConfig>) => void;
  updateFairingPoint: (index: number, updates: Partial<FairingPoint>) => void;
  addFairingPoint: () => void;
  removeFairingPoint: (index: number) => void;

  addShape: (type: ShapeType) => void;
  updateShape: (id: string, updates: Partial<SceneShape>) => void;
  removeShape: (id: string) => void;
  duplicateShape: (id: string) => void;
  selectShape: (id: string | null) => void;
  toggleShapeVisible: (id: string) => void;

  addGroup: (name?: string) => void;
  renameGroup: (id: string, name: string) => void;
  removeGroup: (id: string) => void;
  toggleGroupVisible: (id: string) => void;
  assignShapeToGroup: (shapeId: string, groupId: string | null) => void;

  setTransformMode: (mode: TransformMode) => void;
  setGridSnap: (v: boolean) => void;
  setGridSize: (v: number) => void;
  setIsDragging: (v: boolean) => void;
  setCameraPreset: (preset: string | null) => void;

  snapToFloor: (id: string) => void;
  centerOnAxis: (id: string) => void;
  stackAbove: (id: string, targetId: string) => void;
}

export const useStore = create<State>((set) => ({
  fairing: DEFAULT_FAIRING,
  shapes: [],
  groups: [],
  selectedId: null,
  transformMode: 'translate',
  gridSnap: false,
  gridSize: 0.1,
  isDragging: false,
  cameraPreset: null,

  updateFairingField: (updates) =>
    set((s) => ({ fairing: { ...s.fairing, ...updates } })),

  updateFairingPoint: (index, updates) =>
    set((s) => {
      const points = s.fairing.points.map((p, i) =>
        i === index ? { ...p, ...updates } : p
      );
      if ('height' in updates) points.sort((a, b) => a.height - b.height);
      return { fairing: { ...s.fairing, points } };
    }),

  addFairingPoint: () =>
    set((s) => {
      const pts = s.fairing.points;
      const last = pts[pts.length - 1] ?? { height: 0, radius: 1 };
      const newPt: FairingPoint = {
        height: last.height + 1,
        radius: Math.max(0.05, last.radius - 0.3),
      };
      return { fairing: { ...s.fairing, points: [...pts, newPt] } };
    }),

  removeFairingPoint: (index) =>
    set((s) => ({
      fairing: {
        ...s.fairing,
        points: s.fairing.points.filter((_, i) => i !== index),
      },
    })),

  addShape: (type) =>
    set((s) => {
      const id = `shape-${idCounter++}`;
      const color = PALETTE[s.shapes.length % PALETTE.length];
      const base = { id, color, notes: '', visible: true, rotation: [0, 0, 0] as [number,number,number], mass: null };
      const shape: SceneShape =
        type === 'box'
          ? { ...base, type, label: `Box ${idCounter - 1}`, position: [0, 0.5, 0], dimensions: { width: 0.6, height: 1.0, depth: 0.6 } }
          : type === 'frustum'
          ? { ...base, type, label: `Frustum ${idCounter - 1}`, position: [0, 0.2, 0], dimensions: { radiusBottom: 0.6, radiusTop: 0.3, height: 0.4 } }
          : { ...base, type, label: `Cylinder ${idCounter - 1}`, position: [0, 0.5, 0], dimensions: { radius: 0.5, height: 1.0 } };
      return { shapes: [...s.shapes, shape], selectedId: id };
    }),

  updateShape: (id, updates) =>
    set((s) => ({
      shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, ...updates } : sh)),
    })),

  removeShape: (id) =>
    set((s) => ({
      shapes: s.shapes.filter((sh) => sh.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
      groups: s.groups.map((g) => ({ ...g, shapeIds: g.shapeIds.filter((sid) => sid !== id) })),
    })),

  duplicateShape: (id) =>
    set((s) => {
      const src = s.shapes.find((sh) => sh.id === id);
      if (!src) return s;
      const newId = `shape-${idCounter++}`;
      const copy: SceneShape = {
        ...src,
        id: newId,
        label: `${src.label} copy`,
        position: [src.position[0] + 0.3, src.position[1], src.position[2] + 0.3],
        visible: true,
      };
      // Duplicated shape is ungrouped
      return { shapes: [...s.shapes, copy], selectedId: newId };
    }),

  selectShape: (id) => set({ selectedId: id }),

  toggleShapeVisible: (id) =>
    set((s) => ({
      shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, visible: !sh.visible } : sh)),
    })),

  addGroup: (name) =>
    set((s) => {
      const id = `group-${Date.now()}`;
      const label = name ?? `Integration Config ${groupCounter++}`;
      return { groups: [...s.groups, { id, name: label, shapeIds: [], visible: true }] };
    }),

  renameGroup: (id, name) =>
    set((s) => ({
      groups: s.groups.map((g) => (g.id === id ? { ...g, name } : g)),
    })),

  removeGroup: (id) =>
    set((s) => ({ groups: s.groups.filter((g) => g.id !== id) })),

  toggleGroupVisible: (id) =>
    set((s) => ({
      groups: s.groups.map((g) => (g.id === id ? { ...g, visible: !g.visible } : g)),
    })),

  assignShapeToGroup: (shapeId, groupId) =>
    set((s) => ({
      groups: s.groups.map((g) => {
        if (g.id === groupId) {
          // Add to this group if not already a member
          return g.shapeIds.includes(shapeId) ? g : { ...g, shapeIds: [...g.shapeIds, shapeId] };
        }
        // Remove from all other groups
        return { ...g, shapeIds: g.shapeIds.filter((id) => id !== shapeId) };
      }),
    })),

  setTransformMode: (mode) => set({ transformMode: mode }),
  setGridSnap: (v) => set({ gridSnap: v }),
  setGridSize: (v) => set({ gridSize: v }),
  setIsDragging: (v) => set({ isDragging: v }),
  setCameraPreset: (preset) => set({ cameraPreset: preset }),

  snapToFloor: (id) =>
    set((s) => ({
      shapes: s.shapes.map((sh) =>
        sh.id === id ? { ...sh, position: [sh.position[0], getShapeHalfHeight(sh), sh.position[2]] } : sh
      ),
    })),

  centerOnAxis: (id) =>
    set((s) => ({
      shapes: s.shapes.map((sh) => (sh.id === id ? { ...sh, position: [0, sh.position[1], 0] } : sh)),
    })),

  stackAbove: (id, targetId) =>
    set((s) => {
      const target = s.shapes.find((sh) => sh.id === targetId);
      if (!target) return s;
      const top = getShapeTop(target);
      return {
        shapes: s.shapes.map((sh) =>
          sh.id === id ? { ...sh, position: [sh.position[0], top + getShapeHalfHeight(sh), sh.position[2]] } : sh
        ),
      };
    }),
}));
