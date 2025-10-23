import React, { useRef, useEffect, useMemo, Suspense } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { z } from 'zod';
import { ConfigSchema, BindingEngine, SceneAdapter, AssetRef, SceneNode } from '@triad/config';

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

  stretchNode(target: string, axis: 'x' | 'y' | 'z', amount: number): void {
    const obj = this.getNode(target);
    if (obj) {
      obj.scale[axis] = amount;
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

  spawnInstances(prefabId: string, count: number): SceneNode[] {
    // This is a simplified implementation. In a real scenario, you'd
    // likely have a more sophisticated way of managing instances.
    const prefab = this.getNode(prefabId);
    if (!prefab) return [];

    const instances: SceneNode[] = [];
    for (let i = 0; i < count; i++) {
        const instance = prefab.clone();
        instance.name = `${prefabId}_${i}`;
        this.scene.add(instance);
        instances.push({
            id: instance.name,
            visible: instance.visible,
            color: (instance.material as THREE.MeshStandardMaterial).color.getHexString(),
            position: instance.position.toArray(),
            scale: instance.scale.toArray(),
            rotation: instance.rotation.toArray().slice(0, 3) as Vec3,
        });
    }
    return instances;
  }

  updateInstancePosition(id: string, position: Vec3): void {
    const obj = this.getNode(id);
    if (obj) {
        obj.position.set(...position);
    }
  }

  clearInstances(prefabId: string): void {
    const objectsToRemove = this.scene.children.filter(child => child.name.startsWith(`${prefabId}_`));
    objectsToRemove.forEach(obj => this.scene.remove(obj));
  }

  setNodePosition(id: string, position: Vec3): void {
    const obj = this.getNode(id);
    if (obj) {
        obj.position.set(...position);
    }
  }

  setParent(childId: string, parentId: string): void {
    const child = this.getNode(childId);
    const parent = this.getNode(parentId);
    if (child && parent) {
        parent.add(child);
    }
  }
}

const PergolaScene = ({ onLoaded, onSceneGraphInit }) => {
  const { scene } = useGLTF('/src/tests/data/pergola.glb');
  useEffect(() => {
    if (scene) {
      const nodeNames: string[] = [];
      scene.traverse(node => nodeNames.push(node.name));
      onSceneGraphInit(nodeNames);
      onLoaded(scene);
    }
  }, [scene, onLoaded, onSceneGraphInit]);

  return <primitive object={scene} />;
};

interface Preview3DProps {
  config: Config;
  fieldValues: Record<string, any>;
  onUpdateAsset: (assetId: string, nodeNames: string[]) => void;
}

export const Preview3D: React.FC<Preview3DProps> = ({ config, fieldValues, onUpdateAsset }) => {
  const sceneRef = useRef<THREE.Scene | null>(null);

  const engine = useMemo(() => {
    if (!sceneRef.current) return null;
    const adapter = new R3fSceneAdapter(sceneRef.current, config);
    return new BindingEngine(config, adapter);
  }, [config, sceneRef.current]);

  useEffect(() => {
    if (engine) {
      for (const [fieldId, value] of Object.entries(fieldValues)) {
        engine.updateField(fieldId, value);
      }
    }
  }, [fieldValues, engine]);

  const handleSceneLoaded = (scene: THREE.Scene) => {
    sceneRef.current = scene;
  };

  const handleSceneGraphInit = (nodeNames: string[]) => {
    if (config.assets.length > 0) {
      onUpdateAsset(config.assets[0].id, nodeNames);
    }
  };

  return (
    <div style={{ borderLeft: '1px solid #ccc', background: '#e0e0e0', height: '100%' }}>
      <Canvas>
        <ambientLight intensity={0.5} />
        <pointLight position={[10, 10, 10]} />
        <Suspense fallback={null}>
          <PergolaScene onLoaded={handleSceneLoaded} onSceneGraphInit={handleSceneGraphInit} />
        </Suspense>
        <OrbitControls />
      </Canvas>
    </div>
  );
};