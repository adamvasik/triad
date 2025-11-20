import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { z } from 'zod';
import { ConfigSchema, BindingEngine } from '@triad/config';
import { R3fSceneAdapter } from '../adapters/R3fSceneAdapter';

type Config = z.infer<typeof ConfigSchema>;

interface PergolaSceneProps {
  onLoaded: (scene: THREE.Object3D) => void;
  onSceneGraphInit: (nodeNames: string[], scene: THREE.Object3D) => void;
}

const PergolaScene = ({ onLoaded, onSceneGraphInit }: PergolaSceneProps) => {
  const { scene } = useGLTF('/pergola.glb');
  useEffect(() => {
    if (scene) {
      const nodeNames: string[] = [];
      scene.traverse(node => nodeNames.push(node.name));
      onSceneGraphInit(nodeNames, scene);
      onLoaded(scene);
    }
  }, [scene, onLoaded, onSceneGraphInit]);

  return <primitive object={scene} />;
};

interface Preview3DProps {
  config: Config;
  fieldValues: Record<string, any>;
  onUpdateAsset: (assetId: string, nodeNames: string[]) => void;
  onModelNodesDetected?: (nodeNames: string[]) => void;
  onSceneReady?: (scene: THREE.Object3D) => void;
}

export const Preview3D: React.FC<Preview3DProps> = ({ config, fieldValues, onUpdateAsset, onModelNodesDetected, onSceneReady }) => {
  const [scene, setScene] = useState<THREE.Object3D | null>(null);

  const engine = useMemo(() => {
    if (!scene) return null;
    const adapter = new R3fSceneAdapter(scene, config);
    return new BindingEngine(config, adapter);
  }, [config, scene]);

  useEffect(() => {
    if (engine) {
      for (const [fieldId, value] of Object.entries(fieldValues)) {
        engine.updateField(fieldId, value);
      }
    }
  }, [fieldValues, engine]);

  const handleSceneLoaded = (scene: THREE.Object3D) => {
    setScene(scene);
    if (onSceneReady) onSceneReady(scene);
  };

  const handleSceneGraphInit = (nodeNames: string[], sceneObj: THREE.Object3D) => {
    if (config.assets && config.assets.length > 0) {
      onUpdateAsset(config.assets[0].id, nodeNames);
    }
    onModelNodesDetected?.(nodeNames);
  };

  return (
    <div style={{ height: '100%', width: '100%', position: 'relative' }}>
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