import * as THREE from 'three';
import { SceneAdapter, Config, AssetRef, SceneNode, Vec3 } from '@triad/config';

function disposeObjectMaterials(root: THREE.Object3D, disposeGeometry = false) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      if (disposeGeometry && node.geometry) {
        node.geometry.dispose();
      }
      if (node.material) {
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        mats.forEach((m) => m?.dispose?.());
      }
    }
  });
}

export class R3fSceneAdapter implements SceneAdapter {
  private initialStates: Map<
    string,
    { position: Vec3; rotation: Vec3; scale: Vec3; visible: boolean; color?: string }
  > = new Map();
  private initialMaterialColors: Map<THREE.Material, string> = new Map();
  private spawnedIds: Set<string> = new Set();
  private prefabBasePos: Map<string, THREE.Vector3> = new Map();

  constructor(private scene: THREE.Object3D, private config: Config) {
    this.captureInitialState();
  }

  setConfig(config: Config): void {
    this.config = config;
  }

  private captureInitialState() {
    this.scene.traverse((node) => {
      if (node.userData?.__triadSpawned) return;
      if (node instanceof THREE.Mesh && node.material) {
        if (Array.isArray(node.material)) {
          node.material = node.material.map((m) => m.clone());
        } else {
          node.material = node.material.clone();
        }
        const clonedMats = Array.isArray(node.material) ? node.material : [node.material];
        clonedMats.forEach((mat) => {
          if (mat && 'color' in mat && (mat as any).color) {
            this.initialMaterialColors.set(mat, '#' + (mat as any).color.getHexString());
          }
        });
      }

      if (node.name) {
        const state: {
          position: Vec3;
          rotation: Vec3;
          scale: Vec3;
          visible: boolean;
          color?: string;
        } = {
          position: node.position.toArray() as Vec3,
          rotation: node.rotation.toArray().slice(0, 3) as Vec3,
          scale: node.scale.toArray() as Vec3,
          visible: node.visible,
        };

        if (node instanceof THREE.Mesh && node.material) {
          const mat = Array.isArray(node.material) ? node.material[0] : node.material;
          if (mat && 'color' in mat && (mat as any).color) {
            state.color = '#' + (mat as any).color.getHexString();
          }
        }

        this.initialStates.set(node.name, state);
      }
    });
  }

  reset() {
    const toRemove: THREE.Object3D[] = [];
    this.scene.traverse((node) => {
      if (node.userData?.__triadSpawned || this.spawnedIds.has(node.name)) {
        toRemove.push(node);
      }
    });
    for (const obj of toRemove) {
      disposeObjectMaterials(obj);
      obj.parent?.remove(obj);
    }
    this.spawnedIds.clear();
    this.prefabBasePos.clear();

    this.initialStates.forEach((state, name) => {
      const node = this.getNode(name);
      if (node) {
        node.position.fromArray(state.position);
        node.rotation.set(state.rotation[0], state.rotation[1], state.rotation[2]);
        node.scale.fromArray(state.scale);
        node.visible = state.visible;

        if (state.color && node instanceof THREE.Mesh && node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach((mat) => {
            if (mat && 'color' in mat && (mat as any).color) {
              (mat as any).color.set(state.color);
              mat.needsUpdate = true;
            }
          });
        }
      }
    });

    this.initialMaterialColors.forEach((hex, mat) => {
      if (mat && 'color' in mat && (mat as any).color) {
        (mat as any).color.set(hex);
        mat.needsUpdate = true;
      }
    });
  }

  dispose() {
    this.reset();
    disposeObjectMaterials(this.scene);
  }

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
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            if (m && 'color' in m && (m as any).color) {
              (m as any).color.set(color);
              m.needsUpdate = true;
            }
          });
        }
      });
    });
  }

  scaleNode(target: string, scale: Vec3): void {
    const obj = this.getNode(target);
    if (obj) {
      obj.scale.set(...scale);
    }
  }

  transformNode(
    target: string,
    translate?: Vec3,
    rotate?: Vec3,
    scale?: Vec3,
  ): void {
    const obj = this.getNode(target);
    if (obj) {
      if (translate) obj.position.add(new THREE.Vector3(...translate));
      if (rotate)
        obj.rotation.setFromVector3(
          new THREE.Vector3(...rotate).multiplyScalar(Math.PI / 180),
        );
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
    return (this.config.assets || []).find((a) => a.id === assetId);
  }

  getAnchorPosition(assetId: string, anchorName: string): Vec3 {
    const asset = this.getAssetMetadata(assetId);
    return asset?.anchors?.[anchorName]?.pivot || [0, 0, 0];
  }

  spawnInstances(prefabId: string, count: number): SceneNode[] {
    const prefab = this.getNode(prefabId);
    if (!prefab) return [];

    const parent = prefab.parent || this.scene;
    const instances: SceneNode[] = [];
    for (let i = 0; i < count; i++) {
      const instance = prefab.clone();
      instance.name = `${prefabId}_${i}`;
      instance.visible = true;
      instance.userData = { ...instance.userData, __triadSpawned: true };
      if (instance instanceof THREE.Mesh && instance.material) {
        instance.material = Array.isArray(instance.material)
          ? instance.material.map((m) => m.clone())
          : instance.material.clone();
      }
      this.spawnedIds.add(instance.name);
      this.prefabBasePos.set(instance.name, prefab.position.clone());
      parent.add(instance);

      let color = '#ffffff';
      if (instance instanceof THREE.Mesh && instance.material) {
        const mat = Array.isArray(instance.material)
          ? instance.material[0]
          : instance.material;
        if (mat && 'color' in mat && (mat as any).color) {
          color = (mat as any).color.getHexString();
        }
      }

      instances.push({
        id: instance.name,
        visible: instance.visible,
        color,
        position: instance.position.toArray() as Vec3,
        scale: instance.scale.toArray() as Vec3,
        rotation: instance.rotation.toArray().slice(0, 3) as Vec3,
      });
    }
    return instances;
  }

  updateInstancePosition(id: string, position: Vec3): void {
    const obj = this.getNode(id);
    if (obj) {
      const base = this.prefabBasePos.get(id);
      if (base) {
        obj.position.set(base.x + position[0], base.y + position[1], base.z + position[2]);
      } else {
        obj.position.set(...position);
      }
    }
  }

  clearInstances(prefabId: string): void {
    const objectsToRemove: THREE.Object3D[] = [];
    this.scene.traverse((child) => {
      if (child.name.startsWith(`${prefabId}_`)) {
        objectsToRemove.push(child);
      }
    });
    objectsToRemove.forEach((obj) => {
      disposeObjectMaterials(obj);
      obj.parent?.remove(obj);
      this.spawnedIds.delete(obj.name);
      this.prefabBasePos.delete(obj.name);
    });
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
