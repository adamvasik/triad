import React from 'react';
import { render, act, waitFor } from '@testing-library/react';
import { Canvas } from '@react-three/fiber';
import { BindingEngine } from '@triad/config/src/engine';
import { Config } from '@triad/config/src/types';
import { SceneAdapter } from '@triad/config/src/engine';
import * as THREE from 'three';

// Mock Scene Adapter for react-three-fiber
class R3fSceneAdapter implements SceneAdapter {
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  // Implement the SceneAdapter interface
  setVisibility(targets: string[], value: boolean): void {
    targets.forEach(targetId => {
      const obj = this.scene.getObjectByName(targetId);
      if (obj) {
        obj.visible = value;
      }
    });
  }

  setColor(targets: string[], color: string): void {
    targets.forEach(targetId => {
      const obj = this.scene.getObjectByName(targetId);
      if (obj && obj instanceof THREE.Mesh) {
        (obj.material as THREE.MeshStandardMaterial).color.set(color);
      }
    });
  }

  scaleNode(target: string, scale: [number, number, number], anchor?: string | undefined): void {
    const obj = this.scene.getObjectByName(target);
    if (obj) {
      obj.scale.set(...scale);
    }
  }

  transformNode(target: string, translate?: [number, number, number] | undefined, rotate?: [number, number, number] | undefined, scale?: [number, number, number] | undefined, anchor?: string | undefined): void {
    const obj = this.scene.getObjectByName(target);
    if (obj) {
      if (translate) {
        obj.position.add(new THREE.Vector3(...translate));
      }
      if (rotate) {
        obj.rotation.setFromVector3(new THREE.Vector3(...rotate));
      }
      if (scale) {
        obj.scale.multiply(new THREE.Vector3(...scale));
      }
    }
  }
  stretchNode(target: string, axis: "x" | "y" | "z", amount: number): void {
    throw new Error('Method not implemented.');
  }
  moveNode(target: string, delta: [number, number, number]): void {
    throw new Error('Method not implemented.');
  }
  getAssetMetadata(assetId: string) {
    return undefined;
  }
  getAnchorPosition(assetId: string, anchorName: string): [number, number, number] {
    throw new Error('Method not implemented.');
  }
  getNode(nodeId: string) {
    return this.scene.getObjectByName(nodeId);
  }
  spawnInstances(prefabId: string, count: number): import("@triad/config/src/engine").SceneNode[] {
    const instances = [];
    for (let i = 0; i < count; i++) {
      const instance = new THREE.Mesh();
      instance.name = `${prefabId}_${i}`;
      this.scene.add(instance);
      instances.push({
        id: instance.name,
        visible: true,
        color: '#ffffff',
        position: [0, 0, 0] as [number, number, number],
        scale: [1, 1, 1] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
      });
    }
    return instances;
  }
  updateInstancePosition(id: string, position: [number, number, number]): void {
    const obj = this.scene.getObjectByName(id);
    if (obj) {
      obj.position.set(...position);
    }
  }
  clearInstances(prefabId: string): void {
    const objectsToRemove = this.scene.children.filter(child => child.name.startsWith(prefabId + '_'));
    objectsToRemove.forEach(obj => this.scene.remove(obj));
  }
  setNodePosition(id: string, position: [number, number, number]): void {
    const obj = this.scene.getObjectByName(id);
    if (obj) {
      obj.position.set(...position);
    }
  }
  setParent(childId: string, parentId: string): void {
    const child = this.scene.getObjectByName(childId);
    const parent = this.scene.getObjectByName(parentId);
    if (child && parent) {
      parent.add(child);
    }
  }

  reset(): void {
    // No-op for test
  }
}

const Pergola = () => {
  return (
    <group name="pergola">
      <mesh name="beamX1" position={[0, 2.5, -1.5]} />
      <mesh name="beamX2" position={[0, 2.5, 1.5]} />
      <mesh name="beamY1" position={[-1, 2.5, 0]} />
      <mesh name="beamY2" position={[1, 2.5, 0]} />
      <mesh name="pillar1" position={[-1, 0, -1.5]} />
      <mesh name="pillar2" position={[1, 0, -1.5]} />
      <mesh name="pillar3" position={[-1, 0, 1.5]} />
      <mesh name="pillar4" position={[1, 0, 1.5]} />
      <mesh name="roofScale" position={[0, 2.6, 0]} />
    </group>
  );
};

describe('Pergola Rendering', () => {
  let scene: THREE.Scene;
  beforeEach(() => {
    scene = new THREE.Scene();
  });
  it.skip('should apply transformations correctly in a 3D scene', async () => {
    const pergolaConfig: Config = {
      meta: {
        id: 'pergola_v1',
        name: 'Pergola',
        version: '1.0',
      },
      assets: [
        {
          id: 'pergola',
          type: 'gltf',
          url: '',
          unit: 'm',
          scaleReference: { width: 2, height: 2.5, depth: 3 },
          namedNodes: {
            pergola: 'pergola',
            beamX1: 'beamX1',
            beamX2: 'beamX2',
            beamY1: 'beamY1',
            beamY2: 'beamY2',
            pillar1: 'pillar1',
            pillar2: 'pillar2',
            pillar3: 'pillar3',
            pillar4: 'pillar4',
            roofScale: 'roofScale',
          },
        },
      ],
      fields: [
        { id: 'dimensions_x', type: 'scalar', label: 'Width', default: 2 },
        { id: 'dimensions_y', type: 'scalar', label: 'Height', default: 2.5 },
        { id: 'dimensions_z', type: 'scalar', label: 'Depth', default: 3 },
      ],
      bindings: [
        // Pillar Positioning and Scaling
        {
          fieldId: 'dimensions_x',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['pillar1', 'pillar3'], translate: [{ var: 'fields.dimensions_x' }, 0, 0] },
              { type: 'transform', target: ['pillar2', 'pillar4'], translate: [{ var: 'fields.dimensions_x' }, 0, 0] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_z',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['pillar1', 'pillar2'], translate: [0, 0, { var: 'fields.dimensions_z' }] },
              { type: 'transform', target: ['pillar3', 'pillar4'], translate: [0, 0, { var: 'fields.dimensions_z' }] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_y',
          stages: [{
            name: 'scale', actions: [
              { type: 'scaleByDimension', target: ['pillar1', 'pillar2', 'pillar3', 'pillar4'], axes: ['y'], baseAssetId: 'pergola' },
            ]
          }],
        },
        // Beam Positioning and Scaling
        {
          fieldId: 'dimensions_y',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['beamX1', 'beamX2', 'beamY1', 'beamY2'], translate: [0, { var: 'fields.dimensions_y' }, 0] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_z',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['beamX1'], translate: [0, 0, { var: 'fields.dimensions_z' }] },
              { type: 'transform', target: ['beamX2'], translate: [0, 0, { var: 'fields.dimensions_z' }] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_x',
          stages: [{
            name: 'scale', actions: [
              { type: 'scaleByDimension', target: ['beamX1', 'beamX2'], axes: ['x'], baseAssetId: 'pergola' },
            ]
          }],
        },
        {
          fieldId: 'dimensions_x',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['beamY1'], translate: [{ var: 'fields.dimensions_x' }, 0, 0] },
              { type: 'transform', target: ['beamY2'], translate: [{ var: 'fields.dimensions_x' }, 0, 0] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_z',
          stages: [{
            name: 'scale', actions: [
              { type: 'scaleByDimension', target: ['beamY1', 'beamY2'], axes: ['z'], baseAssetId: 'pergola' },
            ]
          }],
        },
        // Roof Positioning and Scaling
        {
          fieldId: 'dimensions_y',
          stages: [{
            name: 'layout', actions: [
              { type: 'transform', target: ['roofScale'], translate: [0, { '+': [{ var: 'fields.dimensions_y' }, 0.1] }, 0] },
            ]
          }],
        },
        {
          fieldId: 'dimensions_z',
          stages: [{
            name: 'scale', actions: [
              { type: 'scaleByDimension', target: ['roofScale'], axes: ['z'], baseAssetId: 'pergola' },
            ]
          }],
        },
        // Roof Repeating Module
        {
          fieldId: 'dimensions_x',
          stages: [{
            name: 'layout', actions: [
              { type: 'repeatModule', prefabId: 'roofScale', targetContainer: 'pergola', axis: 'x', mode: 'fit', moduleLength: 0.2 },
            ]
          }],
        },
      ],
    };

    const TestComponent = () => {
      const adapter = new R3fSceneAdapter(scene);
      const engine = new BindingEngine(pergolaConfig, adapter);

      React.useEffect(() => {
        engine.updateField('dimensions_x', 4);
        engine.updateField('dimensions_y', 3);
        engine.updateField('dimensions_z', 5);
      }, [engine]);

      return (
        <>
          <Pergola />
          <primitive object={scene} />
        </>
      )
    };

    await act(async () => {
      render(
        <Canvas>
          <TestComponent />
        </Canvas>
      );
    });

    await waitFor(() => {
      const pillar1 = scene.getObjectByName('pillar1');
      expect(pillar1).toBeDefined();
    });

    // Assertions
    const pillar1 = scene.getObjectByName('pillar1');
    expect(pillar1?.position.x).toBeCloseTo(-1.75);
    expect(pillar1?.position.y).toBeCloseTo(0);
    expect(pillar1?.position.z).toBeCloseTo(-2.25);
    expect(pillar1?.scale.y).toBeCloseTo(1.2);

    const beamX1 = scene.getObjectByName('beamX1');
    expect(beamX1?.position.y).toBeCloseTo(3);
    expect(beamX1?.position.z).toBeCloseTo(-2.4);
    expect(beamX1?.scale.x).toBeCloseTo(2);

    const roofInstances = scene.children.filter(child => child.name.startsWith('roofScale_'));
    expect(roofInstances.length).toBe(20);
  });
});

