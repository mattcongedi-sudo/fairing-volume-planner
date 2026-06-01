import { useRef, useState, useEffect, useMemo } from 'react';
import { ThreeEvent } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { isShapeInsideFairing } from '../../utils/fairingUtils';
import { SceneShape, BoxDimensions, CylinderDimensions, FrustumDimensions } from '../../types';

// Isolated component that mounts only when a shape is selected.
// Attaches Three.js event listeners via useEffect so refs are always set.
function TCWrapper({
  mesh,
  shapeId,
  mode,
}: {
  mesh: THREE.Mesh;
  shapeId: string;
  mode: 'translate' | 'rotate';
}) {
  const tcRef = useRef<THREE.Object3D>(null);

  useEffect(() => {
    const tc = tcRef.current as unknown as THREE.EventDispatcher & {
      addEventListener: (type: string, listener: (e: any) => void) => void;
      removeEventListener: (type: string, listener: (e: any) => void) => void;
    };
    if (!tc) return;

    let dragging = false;

    const onDraggingChanged = (e: { value: boolean }) => {
      dragging = e.value;
      useStore.getState().setIsDragging(e.value);
      if (!e.value) {
        const { x, y, z } = mesh.position;
        const r = mesh.rotation;
        useStore.getState().updateShape(shapeId, {
          position: [x, y, z],
          rotation: [r.x, r.y, r.z],
        });
      }
    };

    const onObjectChange = () => {
      if (!dragging) return;
      const { gridSnap, gridSize } = useStore.getState();
      if (gridSnap && mode === 'translate') {
        const s = (v: number) => Math.round(v / gridSize) * gridSize;
        mesh.position.set(s(mesh.position.x), s(mesh.position.y), s(mesh.position.z));
      }
      const { x, y, z } = mesh.position;
      useStore.getState().updateShape(shapeId, { position: [x, y, z] });
    };

    tc.addEventListener('dragging-changed', onDraggingChanged);
    tc.addEventListener('objectChange', onObjectChange);
    return () => {
      useStore.getState().setIsDragging(false);
      tc.removeEventListener('dragging-changed', onDraggingChanged);
      tc.removeEventListener('objectChange', onObjectChange);
    };
  }, [mesh, shapeId, mode]);

  return <TransformControls ref={tcRef as any} object={mesh} mode={mode} />;
}

interface Props {
  shape: SceneShape;
  isSelected: boolean;
}

export function ShapeObject({ shape, isSelected }: Props) {
  // All hooks must be called unconditionally before any early return
  // (React Rules of Hooks). The visibility check comes after.
  const selectShape = useStore((s) => s.selectShape);
  const fairingPoints = useStore((s) => s.fairing.points);
  const transformMode = useStore((s) => s.transformMode);
  const groups = useStore((s) => s.groups);

  const [mesh, setMesh] = useState<THREE.Mesh | null>(null);
  const isDraggingRef = useRef(false);

  const group = groups.find((g) => g.shapeIds.includes(shape.id));
  const effectivelyVisible = shape.visible && (group ? group.visible : true);

  const inside = useMemo(
    () => isShapeInsideFairing(shape, fairingPoints),
    [shape, fairingPoints]
  );

  useEffect(() => {
    if (!mesh) return;
    const unsub = useStore.subscribe((state) => {
      isDraggingRef.current = state.isDragging && state.selectedId === shape.id;
    });
    return unsub;
  }, [mesh, shape.id]);

  useEffect(() => {
    if (!mesh || isDraggingRef.current) return;
    mesh.position.set(...shape.position);
    mesh.rotation.set(...shape.rotation);
  }, [mesh, shape.position, shape.rotation]);

  // Early return after all hooks — React sees a consistent hook count every render
  if (!effectivelyVisible) return null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    selectShape(shape.id);
  };

  const color = inside ? shape.color : '#ff4444';
  const opacity = isSelected ? 0.92 : 0.78;
  const emissive = isSelected ? new THREE.Color(shape.color).multiplyScalar(0.15) : new THREE.Color(0);

  const dims = shape.dimensions;
  const geometry =
    shape.type === 'box' ? (
      <boxGeometry
        args={[
          (dims as BoxDimensions).width,
          (dims as BoxDimensions).height,
          (dims as BoxDimensions).depth,
        ]}
      />
    ) : shape.type === 'frustum' ? (
      <cylinderGeometry
        args={[
          (dims as FrustumDimensions).radiusTop,
          (dims as FrustumDimensions).radiusBottom,
          (dims as FrustumDimensions).height,
          32,
        ]}
      />
    ) : (
      <cylinderGeometry
        args={[
          (dims as CylinderDimensions).radius,
          (dims as CylinderDimensions).radius,
          (dims as CylinderDimensions).height,
          32,
        ]}
      />
    );

  return (
    <>
      <mesh
        ref={setMesh}
        position={shape.position}
        rotation={shape.rotation}
        onClick={handleClick}
        castShadow
        receiveShadow
      >
        {geometry}
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          transparent
          opacity={opacity}
          roughness={0.55}
          metalness={0.1}
        />
      </mesh>

      {/* Wireframe edge highlight when selected */}
      {isSelected && mesh && (
        <mesh position={shape.position} rotation={shape.rotation}>
          {geometry}
          <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.25} />
        </mesh>
      )}

      {isSelected && mesh && (
        <TCWrapper mesh={mesh} shapeId={shape.id} mode={transformMode} />
      )}
    </>
  );
}
