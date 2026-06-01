import { useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import * as THREE from 'three';
import { useStore } from '../../store/useStore';
import { FairingMesh } from './FairingMesh';
import { ShapeObject } from './ShapeObject';

function CameraController() {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const cameraPreset = useStore((s) => s.cameraPreset);
  const setCameraPreset = useStore((s) => s.setCameraPreset);

  useEffect(() => {
    if (!cameraPreset) return;
    const controls = controlsRef.current;

    switch (cameraPreset) {
      case 'front':
        camera.position.set(0, 5.5, 18);
        if (controls) controls.target.set(0, 5.5, 0);
        break;
      case 'side':
        camera.position.set(18, 5.5, 0);
        if (controls) controls.target.set(0, 5.5, 0);
        break;
      case 'top':
        camera.position.set(0, 22, 0.01);
        if (controls) controls.target.set(0, 0, 0);
        break;
      case 'iso':
        camera.position.set(10, 9, 10);
        if (controls) controls.target.set(0, 5.5, 0);
        break;
    }

    if (controls) controls.update();
    setCameraPreset(null);
  }, [cameraPreset, camera, setCameraPreset]);

  const isDragging = useStore((s) => s.isDragging);

  return (
    <OrbitControls
      ref={controlsRef}
      enabled={!isDragging}
      target={[0, 5.5, 0]}
      minDistance={1}
      maxDistance={60}
    />
  );
}

function SceneContent() {
  const shapes = useStore((s) => s.shapes);
  const selectedId = useStore((s) => s.selectedId);
  const selectShape = useStore((s) => s.selectShape);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.55} />
      <directionalLight position={[8, 12, 6]} intensity={1.2} castShadow />
      <directionalLight position={[-6, 4, -8]} intensity={0.35} />

      {/* Floor grid */}
      <Grid
        position={[0, 0, 0]}
        args={[40, 40]}
        cellSize={0.5}
        cellThickness={0.4}
        cellColor="#2a2d3e"
        sectionSize={2}
        sectionThickness={0.8}
        sectionColor="#4a4d6e"
        fadeDistance={40}
        fadeStrength={1.2}
        infiniteGrid
      />

      {/* Small axes at origin */}
      <axesHelper args={[1]} position={[0, 0.005, 0]} />

      {/* Fairing */}
      <FairingMesh />

      {/* Shapes */}
      {shapes.map((shape) => (
        <ShapeObject key={shape.id} shape={shape} isSelected={shape.id === selectedId} />
      ))}

      {/* Click background to deselect */}
      <mesh
        position={[0, -0.5, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
        onClick={() => selectShape(null)}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial />
      </mesh>

      <CameraController />
    </>
  );
}

export default function Scene() {
  return (
    <Canvas
      camera={{ position: [10, 9, 10], fov: 50, near: 0.1, far: 200 }}
      shadows
      style={{ width: '100%', height: '100%', background: '#0d1117' }}
      onCreated={({ gl }) => {
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
    >
      <SceneContent />
    </Canvas>
  );
}
