import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  Suspense,
  Component,
  ReactNode,
  useCallback,
} from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { useGLTF, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { Config, BindingEngine } from '@triad/config';
import { R3fSceneAdapter } from '../adapters/R3fSceneAdapter';
import { AlertIcon, BoxIcon, EyeIcon, GridIcon, ResetIcon } from './Icons';

class ModelErrorBoundary extends Component<
  {
    onErrorMessage?: (msg: string) => void;
    children: ReactNode;
    resetKey?: string;
  },
  { hasError: boolean; message: string }
> {
  constructor(props: {
    onErrorMessage?: (msg: string) => void;
    children: ReactNode;
    resetKey?: string;
  }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error) {
    this.props.onErrorMessage?.(error.message || 'Failed to load 3D model');
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return <FallbackPlaceholderBox />;
    }
    return this.props.children;
  }
}

interface DynamicModelSceneProps {
  url: string;
  onLoaded: (scene: THREE.Object3D) => void;
  onSceneGraphInit: (nodeNames: string[], scene: THREE.Object3D) => void;
  onSelectNode?: (nodeName: string, multi: boolean) => void;
}

const DynamicModelScene: React.FC<DynamicModelSceneProps> = ({
  url,
  onLoaded,
  onSceneGraphInit,
  onSelectNode,
}) => {
  const { scene } = useGLTF(url);
  const clonedScene = useMemo(() => scene.clone(true) as THREE.Object3D, [scene]);

  const onLoadedRef = useRef(onLoaded);
  const onSceneGraphInitRef = useRef(onSceneGraphInit);
  onLoadedRef.current = onLoaded;
  onSceneGraphInitRef.current = onSceneGraphInit;

  useEffect(() => {
    if (!clonedScene) return;
    const nodeNames: string[] = [];
    clonedScene.traverse((node) => {
      if (node.name) {
        nodeNames.push(node.name);
      }
    });
    onSceneGraphInitRef.current(nodeNames, clonedScene);
    onLoadedRef.current(clonedScene);
  }, [clonedScene]);

  return (
    <primitive
      object={clonedScene}
      onClick={(e: any) => {
        if (!onSelectNode) return;
        e.stopPropagation?.();
        let cur: THREE.Object3D | null = e.object || null;
        while (cur && !cur.name && cur !== clonedScene) {
          cur = cur.parent;
        }
        const targetName = cur?.name;
        if (targetName) {
          const multi = Boolean(
            e.nativeEvent?.shiftKey || e.nativeEvent?.ctrlKey || e.nativeEvent?.metaKey,
          );
          onSelectNode(targetName, multi);
        }
      }}
    />
  );
};

const SceneInvalidator: React.FC<{ trigger: any }> = ({ trigger }) => {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [trigger, invalidate]);
  return null;
};

const FallbackPlaceholderBox: React.FC = () => (
  <mesh position={[0, 0.75, 0]} castShadow receiveShadow>
    <boxGeometry args={[2, 1.5, 2]} />
    <meshStandardMaterial color="#cbd5e1" wireframe roughness={0.6} />
  </mesh>
);

interface Preview3DProps {
  config: Config;
  fieldValues: Record<string, any>;
  onUpdateAsset: (assetId: string, nodeNames: string[]) => void;
  onModelNodesDetected?: (nodeNames: string[]) => void;
  onSceneReady?: (scene: THREE.Object3D) => void;
  onSelectNode?: (nodeName: string, multi: boolean) => void;
  selectedMeshIds?: string[];
}

export const Preview3D: React.FC<Preview3DProps> = ({
  config,
  fieldValues,
  onUpdateAsset,
  onModelNodesDetected,
  onSceneReady,
  onSelectNode,
  selectedMeshIds = [],
}) => {
  const [scene, setScene] = useState<THREE.Object3D | null>(null);
  const [adapter, setAdapter] = useState<R3fSceneAdapter | null>(null);
  const [renderTick, setRenderTick] = useState(0);
  const [orbitTarget, setOrbitTarget] = useState<[number, number, number]>([0, 1.2, 0]);
  const [showGrid, setShowGrid] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [detectedNodeCount, setDetectedNodeCount] = useState(0);
  const [isModelLoading, setIsModelLoading] = useState(true);
  const [modelError, setModelError] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const orbitRef = useRef<any>(null);
  const configRef = useRef(config);
  configRef.current = config;

  const assetIdRef = useRef(config.assets?.[0]?.id);
  assetIdRef.current = config.assets?.[0]?.id;

  const onUpdateAssetRef = useRef(onUpdateAsset);
  onUpdateAssetRef.current = onUpdateAsset;

  const onModelNodesDetectedRef = useRef(onModelNodesDetected);
  onModelNodesDetectedRef.current = onModelNodesDetected;

  const onSceneReadyRef = useRef(onSceneReady);
  onSceneReadyRef.current = onSceneReady;

  const savedEmissivesRef = useRef<
    Map<THREE.Material, { color: THREE.Color; intensity: number }>
  >(new Map());

  const modelUrl = config.assets?.[0]?.url || '/pergola.glb';

  useEffect(() => {
    setIsModelLoading(true);
    setModelError(null);
    setScene(null);
  }, [modelUrl]);

  // Create & dispose R3fSceneAdapter strictly with the loaded Three.js scene lifecycle
  useEffect(() => {
    if (!scene) {
      setAdapter(null);
      return;
    }
    const nextAdapter = new R3fSceneAdapter(scene, configRef.current);
    setAdapter(nextAdapter);
    return () => {
      nextAdapter.dispose();
      setAdapter(null);
    };
  }, [scene]);

  // Apply config bindings and live field values in one pass without recreating adapter/materials
  useEffect(() => {
    if (!adapter) return;
    adapter.setConfig(config);
    const engine = new BindingEngine(config, adapter);
    for (const [fieldId, value] of Object.entries(fieldValues)) {
      engine.fields[fieldId] = value;
    }
    engine.applyAllBindings();
    setRenderTick((t) => t + 1);
  }, [adapter, config, fieldValues]);

  // Apply wireframe mode across scene meshes
  useEffect(() => {
    if (!scene) return;
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((mat) => {
          if ('wireframe' in mat) {
            (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
            mat.needsUpdate = true;
          }
        });
      }
    });
  }, [scene, wireframe]);

  // Highlight selected scene nodes with subtle blue emissive tint
  useEffect(() => {
    if (!scene) return;

    savedEmissivesRef.current.forEach((orig, mat) => {
      if ('emissive' in mat) {
        const m = mat as THREE.MeshStandardMaterial;
        m.emissive.copy(orig.color);
        m.emissiveIntensity = orig.intensity;
        m.needsUpdate = true;
      }
    });
    savedEmissivesRef.current.clear();

    if (selectedMeshIds.length === 0) return;
    const selectedSet = new Set(selectedMeshIds);

    const hasSelectedAncestor = (obj: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (cur.name && selectedSet.has(cur.name)) return true;
        cur = cur.parent;
      }
      return false;
    };

    scene.traverse((node) => {
      if (node instanceof THREE.Mesh && node.material && hasSelectedAncestor(node)) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((mat) => {
          if ('emissive' in mat) {
            const m = mat as THREE.MeshStandardMaterial;
            if (!savedEmissivesRef.current.has(mat)) {
              savedEmissivesRef.current.set(mat, {
                color: m.emissive.clone(),
                intensity: m.emissiveIntensity ?? 1,
              });
            }
            m.emissive.set('#2563eb');
            m.emissiveIntensity = 0.35;
            m.needsUpdate = true;
          }
        });
      }
    });

    return () => {
      savedEmissivesRef.current.forEach((orig, mat) => {
        if ('emissive' in mat) {
          const m = mat as THREE.MeshStandardMaterial;
          m.emissive.copy(orig.color);
          m.emissiveIntensity = orig.intensity;
          m.needsUpdate = true;
        }
      });
      savedEmissivesRef.current.clear();
    };
  }, [scene, selectedMeshIds]);

  const handleSceneLoaded = useCallback((loadedScene: THREE.Object3D) => {
    setScene(loadedScene);
    setIsModelLoading(false);
    setModelError(null);
    const box = new THREE.Box3().setFromObject(loadedScene);
    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      box.getCenter(center);
      setOrbitTarget([center.x, center.y, center.z]);
    } else {
      const pergolaNode = loadedScene.getObjectByName('pergola');
      if (pergolaNode) {
        const wp = new THREE.Vector3();
        pergolaNode.getWorldPosition(wp);
        setOrbitTarget([wp.x, wp.y + 1.5, wp.z]);
      } else {
        setOrbitTarget([0, 1.2, 0]);
      }
    }
    onSceneReadyRef.current?.(loadedScene);
  }, []);

  const handleSceneGraphInit = useCallback((nodeNames: string[]) => {
    setDetectedNodeCount(nodeNames.length);
    if (assetIdRef.current) {
      onUpdateAssetRef.current(assetIdRef.current, nodeNames);
    }
    onModelNodesDetectedRef.current?.(nodeNames);
  }, []);

  const handleResetView = () => {
    const controls = orbitRef.current;
    if (controls) {
      if (controls.object) {
        controls.object.position.set(9, 5, 8);
      }
      controls.target?.set(orbitTarget[0], orbitTarget[1], orbitTarget[2]);
      controls.update?.();
    }
  };

  return (
    <div className="viewport-container">
      {/* Floating Viewport HUD */}
      <div className="viewport-hud">
        <div className="viewport-hud-pill">
          <button
            type="button"
            className="studio-btn studio-btn--sm studio-btn--ghost"
            onClick={handleResetView}
            title="Reset camera view"
          >
            <ResetIcon size={12} />
            Reset View
          </button>
          <button
            type="button"
            className={`studio-btn studio-btn--sm studio-btn--ghost ${
              showGrid ? 'studio-btn--active' : ''
            }`}
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle ground grid"
          >
            <GridIcon size={12} />
            Grid
          </button>
          <button
            type="button"
            className={`studio-btn studio-btn--sm studio-btn--ghost ${
              wireframe ? 'studio-btn--active' : ''
            }`}
            onClick={() => setWireframe((v) => !v)}
            title="Toggle wireframe mode"
          >
            <EyeIcon size={12} />
            Wireframe
          </button>
        </div>

        <div
          className="viewport-hud-pill"
          style={{ padding: '4px 10px', fontSize: '11px', color: 'var(--studio-text-secondary)' }}
        >
          <BoxIcon size={12} />
          <span>{detectedNodeCount} nodes</span>
        </div>
      </div>

      {/* Loading / Error / Context-Lost Overlays */}
      {isModelLoading && !modelError && (
        <div className="viewport-overlay">
          <div className="viewport-card">
            <div style={{ fontWeight: 600, fontSize: 13 }}>Loading 3D Asset...</div>
            <div style={{ fontSize: 11.5, color: 'var(--studio-text-muted)', marginTop: 4 }}>
              Preparing scene graph and bindings
            </div>
          </div>
        </div>
      )}

      {modelError && (
        <div className="viewport-overlay">
          <div className="viewport-card" style={{ borderColor: '#fecaca' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: 'var(--studio-danger)',
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              <AlertIcon size={15} />
              3D Model Failed to Load
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--studio-text-secondary)', margin: '6px 0 0' }}>
              {modelError}. Upload or select a valid .GLB asset from the toolbar above.
            </p>
          </div>
        </div>
      )}

      {contextLost && (
        <div className="viewport-overlay">
          <div className="viewport-card">
            <div style={{ fontWeight: 600, fontSize: 13 }}>WebGL Context Interrupted</div>
            <div style={{ fontSize: 11.5, color: 'var(--studio-text-muted)', marginTop: 4 }}>
              Attempting graphics context recovery...
            </div>
          </div>
        </div>
      )}

      <Canvas
        frameloop="demand"
        shadows
        camera={{ position: [9, 5, 8], fov: 45 }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          const handleLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
          };
          const handleRestored = () => setContextLost(false);
          canvas.addEventListener('webglcontextlost', handleLost);
          canvas.addEventListener('webglcontextrestored', handleRestored);
        }}
      >
        <SceneInvalidator trigger={{ renderTick, scene, showGrid, wireframe, selectedMeshIds }} />
        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.55]} />
        <directionalLight position={[10, 15, 10]} intensity={1.1} castShadow />
        {showGrid && <gridHelper args={[20, 20, '#cbd5e1', '#e2e8f0']} />}
        <ModelErrorBoundary
          resetKey={modelUrl}
          onErrorMessage={(msg) => {
            setIsModelLoading(false);
            setModelError(msg);
          }}
        >
          <Suspense fallback={<FallbackPlaceholderBox />}>
            <DynamicModelScene
              url={modelUrl}
              onLoaded={handleSceneLoaded}
              onSceneGraphInit={handleSceneGraphInit}
              onSelectNode={onSelectNode}
            />
          </Suspense>
        </ModelErrorBoundary>
        <OrbitControls
          ref={orbitRef}
          target={orbitTarget}
          makeDefault
          enableDamping
          dampingFactor={0.08}
        />
      </Canvas>
    </div>
  );
};
