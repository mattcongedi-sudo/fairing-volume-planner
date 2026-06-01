export type ShapeType = 'box' | 'cylinder' | 'frustum';
export type TransformMode = 'translate' | 'rotate';

export interface FairingPoint {
  height: number;
  radius: number;
}

export interface FairingConfig {
  name: string;
  points: FairingPoint[];
  wallThickness: number;
  visible: boolean;
  segments: number;
}

export interface BoxDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface CylinderDimensions {
  radius: number;
  height: number;
}

export interface FrustumDimensions {
  radiusBottom: number;
  radiusTop: number;
  height: number;
}

export interface SceneShape {
  id: string;
  type: ShapeType;
  label: string;
  position: [number, number, number];
  rotation: [number, number, number];
  dimensions: BoxDimensions | CylinderDimensions | FrustumDimensions;
  color: string;
  mass: number | null;
  notes: string;
  visible: boolean;
}

export interface ShapeGroup {
  id: string;
  name: string;
  shapeIds: string[];
  visible: boolean;
}
