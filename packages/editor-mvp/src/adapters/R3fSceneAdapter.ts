import * as THREE from 'three';
import { SceneAdapter, Config, AssetRef, SceneNode, Vec3 } from '@triad/config';

export class R3fSceneAdapter implements SceneAdapter {
    private initialStates: Map<string, { position: Vec3; rotation: Vec3; scale: Vec3; visible: boolean; color?: string }> = new Map();

    constructor(private scene: THREE.Object3D, private config: Config) {
        this.captureInitialState();
    }

    private captureInitialState() {
        this.scene.traverse((node) => {
            if (node instanceof THREE.Mesh || node instanceof THREE.Group || node instanceof THREE.Object3D) {
                const state: any = {
                    position: node.position.toArray(),
                    rotation: node.rotation.toArray().slice(0, 3),
                    scale: node.scale.toArray(),
                    visible: node.visible,
                };

                if (node instanceof THREE.Mesh && node.material) {
                    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
                    if (mat && 'color' in mat) {
                        state.color = '#' + (mat as any).color.getHexString();
                    }
                }

                this.initialStates.set(node.name, state);
            }
        });
    }

    // This method is called by BindingEngine via type assertion
    reset() {
        this.initialStates.forEach((state, name) => {
            const node = this.getNode(name);
            if (node) {
                node.position.fromArray(state.position);
                node.rotation.fromArray(state.rotation as any); // Three.js types mismatch slightly but array works
                node.scale.fromArray(state.scale);
                node.visible = state.visible;

                if (state.color && node instanceof THREE.Mesh && node.material) {
                    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
                    if (mat && 'color' in mat) {
                        (mat as any).color.set(state.color);
                    }
                }
            }
        });

        // Also clear any instances created
        // This is tricky because we don't track them explicitly here, but we can implement a cleanup if needed.
        // For now, basic reset is enough for transforms.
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
            if (obj instanceof THREE.Mesh && obj.material) {
                // Handle both single material and array of materials
                if (Array.isArray(obj.material)) {
                    obj.material.forEach(m => {
                        if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
                            m.color.set(color);
                        }
                    });
                } else if (obj.material instanceof THREE.MeshStandardMaterial || obj.material instanceof THREE.MeshBasicMaterial) {
                    obj.material.color.set(color);
                }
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
        return (this.config.assets || []).find(a => a.id === assetId);
    }

    getAnchorPosition(assetId: string, anchorName: string): Vec3 {
        const asset = this.getAssetMetadata(assetId);
        return asset?.anchors?.[anchorName]?.pivot || [0, 0, 0];
    }

    spawnInstances(prefabId: string, count: number): SceneNode[] {
        const prefab = this.getNode(prefabId);
        if (!prefab) return [];

        const instances: SceneNode[] = [];
        for (let i = 0; i < count; i++) {
            const instance = prefab.clone();
            instance.name = `${prefabId}_${i}`;
            this.scene.add(instance);

            // Get color safely
            let color = '#ffffff';
            if (instance instanceof THREE.Mesh && instance.material) {
                const mat = Array.isArray(instance.material) ? instance.material[0] : instance.material;
                if ('color' in mat) {
                    color = (mat as any).color.getHexString();
                }
            }

            instances.push({
                id: instance.name,
                visible: instance.visible,
                color: color,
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
