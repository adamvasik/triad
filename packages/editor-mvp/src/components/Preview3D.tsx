import React, { useRef, useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { z } from 'zod';
import { ConfigSchema, BindingEngine, SceneAdapter, AssetRef } from '@triad/config';

type Config = z.infer<typeof ConfigSchema>;
type Vec3 = [number, number, number];

class R3fSceneAdapter implements SceneAdapter {
  constructor(private scene: THREE.Scene, private config: Config) {}

  private findObjects(targets: string[]): THREE.Object3D[] {
    const objects: THREE.Object3D[] = [];
    this.scene.traverse((node) => {
      if (targets.includes(node.name)) {
        objects.push(node);
      }
    });
    return objects;
  }

  getNode(nodeId: string): THREE.Object3D | undefined {
    return this.scene.getObjectByName(nodeId);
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

  scaleNode(target: string, scale: Vec3, anchor?: string): void {
    const obj = this.getNode(target);
    if (obj) {
      obj.scale.set(...scale);
    }
  }

  transformNode(target: string, translate?: Vec3, rotate?: Vec3, scale?: Vec3, anchor?: string): void {
    const obj = this.getNode(target);
    if (obj) {
      if (translate) obj.position.add(new THREE.Vector3(...translate));
      if (rotate) obj.rotation.setFromVector3(new THREE.Vector3(...rotate).multiplyScalar(Math.PI / 180));
      if (scale) obj.scale.multiply(new THREE.Vector3(...scale));
    }
  }

  moveNode(target: string, delta: Vec3): void {
    const obj = this.getNode(target);
    if (obj) {
      obj.position.add(new THREE.Vector3(...delta));
    }
  }

  getAssetMetadata(assetId: string): AssetRef | undefined {
    return this.config.assets.find(a => a.id === assetId);
  }

  getAnchorPosition(assetId: string, anchorName: string): Vec3 {
    const asset = this.getAssetMetadata(assetId);
    // In a real scenario, you'd get the world position of the anchor node.
    // For this mock, we'll just use the pivot.
    return asset?.anchors?.[anchorName]?.pivot || [0, 0, 0];
  }
}

interface EngineManagerProps {
  config: Config;
  fieldValues: Record<string, any>;
}

const EngineManager: React.FC<EngineManagerProps> = ({ config, fieldValues }) => {
  const { scene } = useThree();
  const engineRef = useRef<BindingEngine | null>(null);
  const sceneAdapter = useMemo(() => new R3fSceneAdapter(scene, config), [scene, config]);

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