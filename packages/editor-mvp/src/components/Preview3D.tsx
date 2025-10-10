import React, { useRef, useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { z } from 'zod';
import { ConfigSchema, BindingEngine, SceneAdapter } from '@triad/config';

type Config = z.infer<typeof ConfigSchema>;

class R3fSceneAdapter implements SceneAdapter {
  constructor(private scene: THREE.Scene) {}

  private findObjects(targets: string[]): THREE.Object3D[] {
    const objects: THREE.Object3D[] = [];
    this.scene.traverse((node) => {
      if (targets.includes(node.name)) {
        objects.push(node);
      }
    });
    return objects;
  }

  setVisibility(targets: string[], value: boolean): void {
    const objects = this.findObjects(targets);
    objects.forEach((obj) => (obj.visible = value));
  }

  setColor(targets: string[], color: string): void {
    const objects = this.findObjects(targets);
    objects.forEach((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.color.set(color);
      }
    });
  }
}

interface EngineManagerProps {
  config: Config;
  fieldValues: Record<string, any>;
}

const EngineManager: React.FC<EngineManagerProps> = ({ config, fieldValues }) => {
  const { scene } = useThree();
  const engineRef = useRef<BindingEngine | null>(null);
  const sceneAdapter = useMemo(() => new R3fSceneAdapter(scene), [scene]);

  // Initialize engine and update its config
  useEffect(() => {
    if (!engineRef.current) {
      engineRef.current = new BindingEngine(config, sceneAdapter);
    } else {
      engineRef.current.config = config;
    }
  }, [config, sceneAdapter]);

  // Update engine state when live field values change
  useEffect(() => {
    if (engineRef.current) {
      for (const [fieldId, value] of Object.entries(fieldValues)) {
        engineRef.current.updateField(fieldId, value);
      }
    }
  }, [fieldValues]);

  return null;
};

const MockScene = () => {
  return (
    <>
      <mesh name="body" position={[-1, 0, 0]}>
        <boxGeometry />
        <meshStandardMaterial color="white" />
      </mesh>
      <mesh name="spoiler" position={[1, 0.5, 0]}>
        <boxGeometry args={[0.5, 0.1, 1.5]} />
        <meshStandardMaterial color="grey" />
      </mesh>
      <mesh name="rim_sport" position={[0, -0.5, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.2, 32]} />
        <meshStandardMaterial color="silver" />
      </mesh>
    </>
  );
};

interface Preview3DProps {
  config: Config;
  fieldValues: Record<string, any>;
}

export const Preview3D: React.FC<Preview3DProps> = ({ config, fieldValues }) => {
  return (
    <div style={{ borderLeft: '1px solid #ccc', background: '#e0e0e0', height: '100%' }}>
      <Canvas>
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} />
        <MockScene />
        <EngineManager config={config} fieldValues={fieldValues} />
      </Canvas>
    </div>
  );
};