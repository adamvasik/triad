import {
  Config,
  BindingAction,
  ScaleByDimensionAction,
  TransformAction,
  MoveWithAnchorAction,
  AssetRef,
  Field,
  RepeatModuleAction,
  ReflowLayoutAction,
  StretchGeometryAction,
} from "./types";
import { evaluate } from "./evaluator";
import { handleScaleByDimension } from "./actions/scaleByDimension";
import { handleTransform } from "./actions/transform";
import { handleMoveWithAnchor } from "./actions/moveWithAnchor";
import { handleRepeatModule } from "./actions/repeatModule";
import { handleReflowLayout } from "./actions/reflowLayout";
import { handleStretchGeometry } from "./actions/stretchGeometry";
import { setColor } from "./actions/setColor";
import { setVisibility } from "./actions/setVisibility";

type Vec3 = [number, number, number];

export interface SceneNode {
    id: string;
    visible: boolean;
    color: string;
    position: Vec3;
    scale: Vec3;
    rotation: Vec3;
}

/**
 * An adapter interface for a generic 3D scene.
 * This allows the BindingEngine to be decoupled from any specific 3D library.
 */
export interface SceneAdapter {
  setVisibility(targets: string[], value: boolean): void;
  setColor(targets: string[], color: string): void;
  scaleNode(target: string, scale: Vec3, anchor?: string): void;
  transformNode(
      target: string,
      translate?: Vec3,
      rotate?: Vec3,
      scale?: Vec3,
      anchor?: string
  ): void;
  stretchNode(target: string, axis: 'x' | 'y' | 'z', amount: number): void;
  moveNode(target: string, delta: Vec3): void;
  getAssetMetadata(assetId: string): AssetRef | undefined;
  getAnchorPosition(assetId: string, anchorName: string): Vec3;
  getNode(nodeId: string): any;
  spawnInstances(prefabId: string, count: number): SceneNode[];
  updateInstancePosition(id: string, position: Vec3): void;
  clearInstances(prefabId: string): void;
  setNodePosition(id: string, position: Vec3): void;
  setParent(childId: string, parentId: string): void;
}

/**
 * A mock implementation of the SceneAdapter for testing purposes.
 * It simulates a 3D scene with a simple record of nodes.
 */
export class MockScene implements SceneAdapter {
  nodes: Record<string, SceneNode> = {};
  private initialNodes: Record<string, SceneNode> = {};
  assets: Record<string, AssetRef> = {};
  private instances: Record<string, string[]> = {};

  constructor(nodeIds: string[] = [], assets: AssetRef[] = []) {
    for (const id of nodeIds) {
      const node = {
        id,
        visible: true,
        color: '#ffffff',
        position: [0, 0, 0] as Vec3,
        scale: [1, 1, 1] as Vec3,
        rotation: [0, 0, 0] as Vec3,
      };
      this.nodes[id] = JSON.parse(JSON.stringify(node));
      this.initialNodes[id] = JSON.parse(JSON.stringify(node));
    }
    for (const asset of assets) {
      this.assets[asset.id] = asset;
    }
  }

  reset() {
    this.nodes = JSON.parse(JSON.stringify(this.initialNodes));
    this.instances = {};
  }

  setVisibility(targets: string[], value: boolean) {
    for (const targetId of targets) {
      if (this.nodes[targetId]) {
        this.nodes[targetId].visible = value;
      }
    }
  }

  setColor(targets: string[], color: string) {
    for (const targetId of targets) {
      if (this.nodes[targetId]) {
        this.nodes[targetId].color = color;
      }
    }
  }

  scaleNode(target: string, scale: Vec3, anchor?: string) {
    if (this.nodes[target]) {
      this.nodes[target].scale = scale;
    }
  }

  stretchNode(target: string, axis: 'x' | 'y' | 'z', amount: number): void {
    if (this.nodes[target]) {
        this.nodes[target].scale[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] = amount;
    }
  }

  transformNode(
      target: string,
      translate?: Vec3,
      rotate?: Vec3,
      scale?: Vec3,
      anchor?: string
  ) {
    if (this.nodes[target]) {
      if (translate) {
        this.nodes[target].position = [
          this.nodes[target].position[0] + translate[0],
          this.nodes[target].position[1] + translate[1],
          this.nodes[target].position[2] + translate[2],
        ];
      }
      if (rotate) {
        this.nodes[target].rotation = [
            this.nodes[target].rotation[0] + rotate[0],
            this.nodes[target].rotation[1] + rotate[1],
            this.nodes[target].rotation[2] + rotate[2],
        ];
      }
      if (scale) {
        this.nodes[target].scale = [
            this.nodes[target].scale[0] * scale[0],
            this.nodes[target].scale[1] * scale[1],
            this.nodes[target].scale[2] * scale[2],
        ];
      }
    }
  }

  moveNode(target: string, delta: Vec3) {
    if (this.nodes[target]) {
      this.nodes[target].position = [
        this.nodes[target].position[0] + delta[0],
        this.nodes[target].position[1] + delta[1],
        this.nodes[target].position[2] + delta[2],
      ];
    }
  }

  getAssetMetadata(assetId: string): AssetRef | undefined {
    return this.assets[assetId];
  }

  getAnchorPosition(assetId: string, anchorName: string): Vec3 {
    const asset = this.assets[assetId];
    if (asset && asset.anchors && asset.anchors[anchorName]) {
      return asset.anchors[anchorName].pivot;
    }
    return [0, 0, 0];
  }

  getNode(nodeId: string) {
    return this.nodes[nodeId];
  }

  spawnInstances(prefabId: string, count: number): SceneNode[] {
    this.clearInstances(prefabId);
    const newInstances: SceneNode[] = [];
    for (let i = 0; i < count; i++) {
        const id = `${prefabId}_${i}`;
        const node = {
            id,
            visible: true,
            color: '#ffffff',
            position: [0, 0, 0] as Vec3,
            scale: [1, 1, 1] as Vec3,
            rotation: [0, 0, 0] as Vec3,
        };
        this.nodes[id] = node;
        newInstances.push(node);
        if (!this.instances[prefabId]) {
            this.instances[prefabId] = [];
        }
        this.instances[prefabId].push(id);
    }
    return newInstances;
  }

    updateInstancePosition(id: string, position: Vec3): void {
        if (this.nodes[id]) {
            this.nodes[id].position = position;
        }
    }

    clearInstances(prefabId: string): void {
        const instanceIds = this.instances[prefabId] || [];
        for (const id of instanceIds) {
            delete this.nodes[id];
        }
        delete this.instances[prefabId];
    }

    setNodePosition(id: string, position: Vec3): void {
        if (this.nodes[id]) {
            this.nodes[id].position = position;
        }
    }

    setParent(childId: string, parentId: string): void {
        // In a real implementation, this would modify the scene graph.
        // For the mock, we can just record the parent-child relationship.
        if (this.nodes[childId] && this.nodes[parentId]) {
            (this.nodes[childId] as any).parent = parentId;
        }
    }
}

/**
 * The core runtime engine that processes a configuration and applies bindings
 * to a scene.
 */
export class BindingEngine {
  public fields: Record<string, any> = {};
  public derived: Record<string, any> = {};

  /**
   * Creates an instance of the BindingEngine.
   * @param config The configuration object that defines the fields, bindings, and actions.
   * @param scene The adapter for the 3D scene that the engine will manipulate.
   */
  constructor(public config: Config, public scene: SceneAdapter) {
    this.initializeDefaultFieldValues();
    this.applyAllBindings();
  }

  /**
   * Initializes the field values from the 'default' property in the config.
   */
  private initializeDefaultFieldValues() {
    for (const field of this.config.fields) {
      if (field.default !== undefined) {
        this.fields[field.id] = field.default;
      }
    }
  }

  /**
   * Updates a field's value and triggers all relevant bindings.
   * @param fieldId The ID of the field to update.
   * @param value The new value for the field.
   */
  public updateField(fieldId: string, value: any) {
    this.fields[fieldId] = value;
    this.applyAllBindings();
  }

  /**
   * Applies all bindings to the scene, based on the current field values.
   * This method iterates through all the bindings and their stages, and executes the actions
   * for each stage in a deterministic order.
   */
  public applyAllBindings() {
    // Reset the scene to its initial state before applying bindings
    if ((this.scene as MockScene).reset) {
      (this.scene as MockScene).reset();
    }
    
    // Re-initialize derived values
    this.derived = {};

    const STAGES = ['pre', 'scale', 'layout', 'finalize'];

    for (const stageName of STAGES) {
      for (const binding of this.config.bindings) {
        const conditionMet = binding.when ? this.resolve(binding.when) : true;
        if (conditionMet) {
          const stage = binding.stages?.find((s) => s.name === stageName);
          if (stage) {
            for (const action of stage.actions) {
              this.execute(action, binding.fieldId);
            }
          }
        }
      }
    }
  }

  /**
   * Executes a single binding action on the scene.
   * @param action The action to execute.
   * @param fieldId The ID of the field that triggered this action.
   */
  private execute(action: BindingAction, fieldId: string) {
    const context = { fields: this.fields, derived: this.derived };
    const actionMap: Record<
      string,
      (action: any, scene: SceneAdapter, resolve: any) => void
    > = {
      setVisibility: (action, scene, resolve) =>
        setVisibility(scene, action.target, resolve(action.value, context)),
      setColor: (action, scene, resolve) =>
        setColor(scene, action.target, resolve(action.color, context)),
      scaleByDimension: (action, scene, resolve) =>
        handleScaleByDimension.call(this, action, scene),
      transform: (action, scene, resolve) =>
        handleTransform.call(this, action, scene, resolve),
      moveWithAnchor: (action, scene, resolve) =>
        handleMoveWithAnchor(action, scene, resolve),
      repeatModule: (action, scene, resolve) =>
        handleRepeatModule.call(this, action, scene, resolve),
      reflowLayout: (action, scene, resolve) =>
        handleReflowLayout(action, scene, resolve),
      stretchGeometry: (action, scene, resolve) =>
        handleStretchGeometry(action, scene, resolve),
    };

    const handler = actionMap[action.type];
    if (handler) {
      handler(action, this.scene, this.resolve.bind(this));
    } else {
      console.warn(`Unsupported action type: ${(action as any).type}`);
    }
  }

  /**
   * Resolves a value that could be either a literal or an expression.
   * If it's an expression object, it's evaluated; otherwise, it's returned directly.
   * @param valOrExpr The value or expression to resolve.
   * @returns The resolved value.
   */
  private resolve(valOrExpr: any, context?: any): any {
    if (Array.isArray(valOrExpr)) {
      return valOrExpr.map(item => this.resolve(item, context));
    }
    if (typeof valOrExpr === 'object' && valOrExpr !== null) {
      // It's likely an expression object, so we evaluate it.
      return evaluate(valOrExpr, context || { fields: this.fields, derived: this.derived });
    }
    // It's a literal value, so return it as is.
    return valOrExpr;
  }
}
