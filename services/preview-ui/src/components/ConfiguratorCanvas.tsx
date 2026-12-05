import React, { Component, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, useGLTF } from '@react-three/drei';
import { RotateCcw, Maximize2, Minimize2 } from 'lucide-react';
import * as THREE from 'three';
import { BindingEngine, Config } from '@triad/config';
import { R3fSceneAdapter } from '../adapters/R3fSceneAdapter';

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode; resetKey: string; onError?: (err: Error) => void },
  { hasError: boolean }
> {
  constructor(props: {
    fallback: ReactNode;
    children: ReactNode;
    resetKey: string;
    onError?: (err: Error) => void;
  }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const LoadedModel: React.FC<{
  url: string;
  onSceneReady: (scene: THREE.Object3D) => void;
}> = ({ url, onSceneReady }) => {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => scene.clone(true) as unknown as THREE.Object3D, [scene]);

  useEffect(() => {
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    onSceneReady(cloned);
  }, [cloned, onSceneReady]);

  return <primitive object={cloned} />;
};

const SceneInvalidator: React.FC<{ trigger: any }> = ({ trigger }) => {
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [trigger, invalidate]);
  return null;
};

const ResponsiveCamera: React.FC = () => {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera) || size.height <= 0) return;
    const aspect = size.width / size.height;
    const targetFov = aspect < 1 ? Math.min(68, 45 / Math.max(aspect, 0.66)) : 45;
    if (Math.abs(camera.fov - targetFov) > 0.25) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, size.width, size.height, invalidate]);
  return null;
};

interface ConfiguratorCanvasProps {
  config: Config;
  fieldValues: Record<string, any>;
  onDerivedChange?: (derived: Record<string, any>) => void;
  onSceneChange?: (scene: THREE.Object3D | null) => void;
}

export const ConfiguratorCanvas: React.FC<ConfiguratorCanvasProps> = ({
  config,
  fieldValues,
  onDerivedChange,
  onSceneChange,
}) => {
  const [scene, setScene] = useState<THREE.Object3D | null>(null);
  const [modelError, setModelError] = useState<string>('');
  const [retryTick, setRetryTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsRef = useRef<any>(null);
  const cleanupContextRef = useRef<(() => void) | null>(null);
  const [orbitTarget, setOrbitTarget] = useState<[number, number, number]>([0, 1.2, 0]);
  const [modelRadius, setModelRadius] = useState<number>(6);

  const modelUrl = config.assets?.[0]?.url || '/pergola.glb';

  useEffect(() => {
    setModelError('');
    setScene(null);
    onSceneChange?.(null);
  }, [modelUrl, retryTick, onSceneChange]);

  useEffect(() => {
    return () => {
      cleanupContextRef.current?.();
      cleanupContextRef.current = null;
    };
  }, []);

  const adapterAndEngine = useMemo(() => {
    if (!scene) return null;
    const adapter = new R3fSceneAdapter(scene, config);
    const engine = new BindingEngine(config, adapter);
    return { adapter, engine };
  }, [scene, config]);

  useEffect(() => {
    return () => {
      adapterAndEngine?.adapter.dispose();
    };
  }, [adapterAndEngine]);

  useEffect(() => {
    onSceneChange?.(scene);
    if (!scene) return;
    const box = new THREE.Box3().setFromObject(scene);
    if (!box.isEmpty()) {
      const center = new THREE.Vector3();
      const sphere = new THREE.Sphere();
      box.getCenter(center);
      box.getBoundingSphere(sphere);
      const radius = Math.max(0.5, sphere.radius);
      setOrbitTarget([center.x, center.y, center.z]);
      setModelRadius(radius);
      if (controlsRef.current?.object) {
        const dist = radius * 2.2;
        controlsRef.current.object.position.set(
          center.x + dist * 0.72,
          center.y + dist * 0.45,
          center.z + dist * 0.72,
        );
        controlsRef.current.target?.set(center.x, center.y, center.z);
        controlsRef.current.update?.();
      }
      return;
    }
    const pergolaNode = scene.getObjectByName('pergola');
    if (pergolaNode) {
      const wp = new THREE.Vector3();
      pergolaNode.getWorldPosition(wp);
      setOrbitTarget([wp.x, wp.y + 1.5, wp.z]);
    } else {
      setOrbitTarget([0, 1.2, 0]);
    }
  }, [scene, onSceneChange]);

  useEffect(() => {
    if (!adapterAndEngine) return;
    const { engine } = adapterAndEngine;
    for (const [fieldId, value] of Object.entries(fieldValues)) {
      engine.fields[fieldId] = value;
    }
    engine.applyAllBindings();
    onDerivedChange?.({ ...engine.derived });
  }, [adapterAndEngine, fieldValues, onDerivedChange]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const applyCameraPreset = (preset: 'iso' | 'front' | 'side' | 'top') => {
    const controls = controlsRef.current;
    if (!controls?.object) return;
    const [tx, ty, tz] = orbitTarget;
    const dist = Math.max(2, modelRadius * 2.2);
    if (preset === 'front') {
      controls.object.position.set(tx, ty + dist * 0.15, tz + dist);
    } else if (preset === 'side') {
      controls.object.position.set(tx + dist, ty + dist * 0.15, tz);
    } else if (preset === 'top') {
      controls.object.position.set(tx, ty + dist * 1.15, tz + 0.01);
    } else {
      controls.object.position.set(tx + dist * 0.72, ty + dist * 0.45, tz + dist * 0.72);
    }
    controls.target?.set(tx, ty, tz);
    controls.update?.();
  };

  const handleResetCamera = () => {
    applyCameraPreset('iso');
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => undefined);
    } else {
      document.exitFullscreen?.().catch(() => undefined);
    }
  };

  const canFullscreen =
    typeof document === 'undefined' || document.fullscreenEnabled !== false;

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full flex-1 min-h-[240px] bg-gradient-to-b from-slate-100 to-slate-200 overflow-hidden ${
        isFullscreen ? 'rounded-none border-0' : 'rounded-2xl border border-slate-200'
      }`}
    >
      <Canvas
        dpr={[1, 2]}
        frameloop="demand"
        shadows
        camera={{ position: [9, 5, 8], fov: 45 }}
        onCreated={({ gl }) => {
          cleanupContextRef.current?.();
          const canvas = gl.domElement;
          const handleLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
          };
          const handleRestored = () => setContextLost(false);
          canvas.addEventListener('webglcontextlost', handleLost);
          canvas.addEventListener('webglcontextrestored', handleRestored);
          cleanupContextRef.current = () => {
            canvas.removeEventListener('webglcontextlost', handleLost);
            canvas.removeEventListener('webglcontextrestored', handleRestored);
          };
        }}
      >
        <SceneInvalidator trigger={{ fieldValues, config, scene }} />
        <ResponsiveCamera />
        <ambientLight intensity={0.65} />
        <hemisphereLight args={['#ffffff', '#cbd5e1', 0.5]} />
        <directionalLight
          position={[8, 14, 10]}
          intensity={1.25}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />

        <ModelErrorBoundary
          resetKey={`${modelUrl}:${retryTick}`}
          fallback={null}
          onError={(err) => setModelError(err?.message || 'Failed to load 3D model.')}
        >
          <Suspense fallback={null}>
            <LoadedModel url={modelUrl} onSceneReady={setScene} />
          </Suspense>
        </ModelErrorBoundary>

        <ContactShadows
          key={JSON.stringify(fieldValues)}
          frames={1}
          position={[0, -0.01, 0]}
          opacity={0.35}
          scale={Math.max(12, modelRadius * 3)}
          blur={2.2}
          far={Math.max(6, modelRadius * 2)}
        />
        <OrbitControls
          ref={controlsRef}
          target={orbitTarget}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={Math.max(0.4, modelRadius * 0.35)}
          maxDistance={Math.max(25, modelRadius * 8)}
          maxPolarAngle={Math.PI / 2 - 0.04}
        />
      </Canvas>

      {!scene && !modelError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none p-4">
          <div className="px-4 py-2 rounded-xl bg-white/90 border border-slate-200 shadow-sm text-xs font-medium text-slate-600">
            Loading 3D model...
          </div>
        </div>
      )}

      {modelError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-100/90 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-sm w-full bg-white border border-red-200 rounded-xl p-4 text-center space-y-2">
            <div className="text-sm font-semibold text-red-700">3D Model Failed to Load</div>
            <div className="text-xs text-slate-600 break-words">{modelError}</div>
            <button
              type="button"
              onClick={() => {
                setModelError('');
                setRetryTick((t) => t + 1);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-4 sm:p-6">
          <div className="bg-white rounded-xl p-4 text-center text-xs font-medium text-slate-700">
            WebGL graphics context interrupted. Attempting recovery...
          </div>
        </div>
      )}

      {/* Canvas Floating Controls */}
      <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 z-10 hidden sm:flex items-center gap-1 bg-white/90 p-1 rounded-xl shadow border border-slate-200">
        {(['iso', 'front', 'side', 'top'] as const).map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => applyCameraPreset(preset)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold uppercase text-slate-700 hover:bg-slate-100"
          >
            {preset}
          </button>
        ))}
      </div>

      <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={handleResetCamera}
          title="Reset camera view"
          aria-label="Reset camera view"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2.5 rounded-xl bg-white/90 hover:bg-white shadow border border-slate-200 text-slate-700"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        {canFullscreen && (
          <button
            type="button"
            onClick={toggleFullscreen}
            title="Toggle fullscreen"
            aria-label="Toggle fullscreen"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center p-2.5 rounded-xl bg-white/90 hover:bg-white shadow border border-slate-200 text-slate-700"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
      </div>
    </div>
  );
};
