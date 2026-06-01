import { useMemo } from 'react';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';

export function FairingMesh() {
  const fairing = useStore((s) => s.fairing);

  const geo = useMemo(() => {
    const pts = fairing.points.map((p) => new THREE.Vector2(p.radius, p.height));
    if (pts.length < 2) return null;
    return new THREE.LatheGeometry(pts, fairing.segments);
  }, [fairing.points, fairing.segments]);

  const outerGeo = useMemo(() => {
    const pts = fairing.points.map(
      (p) => new THREE.Vector2(p.radius + fairing.wallThickness, p.height)
    );
    if (pts.length < 2) return null;
    return new THREE.LatheGeometry(pts, fairing.segments);
  }, [fairing.points, fairing.wallThickness, fairing.segments]);

  if (!geo || !outerGeo || !fairing.visible) return null;

  return (
    <group>
      {/* Inner wall — volume reference */}
      <mesh geometry={geo}>
        <meshStandardMaterial
          color="#7db9e8"
          transparent
          opacity={0.08}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh geometry={geo}>
        <meshBasicMaterial
          color="#4a9eff"
          transparent
          opacity={0.25}
          wireframe
        />
      </mesh>

      {/* Outer shell */}
      <mesh geometry={outerGeo}>
        <meshStandardMaterial
          color="#aac8e8"
          transparent
          opacity={0.06}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      {/* Base ring indicator */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, fairing.points[0]?.height ?? 0, 0]}>
        <ringGeometry args={[fairing.points[0]?.radius ?? 1, (fairing.points[0]?.radius ?? 1) + fairing.wallThickness, fairing.segments]} />
        <meshBasicMaterial color="#4a9eff" transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
