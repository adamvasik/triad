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
  StretchGeometryAction
} from './types';
import { evaluate } from './expression/evaluator';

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
    switch (action.type) {
      case 'setVisibility':
        if (action.value !== undefined) {
            this.scene.setVisibility(action.target, this.resolve(action.value, context));
        }
        break;
      case 'setColor':
        if (action.color !== undefined) {
            this.scene.setColor(action.target, this.resolve(action.color, context));
        }
        break;
      case 'scaleByDimension':
        this.handleScaleByDimension(action as ScaleByDimensionAction, fieldId);
        break;
      case 'transform':
        this.handleTransform(action as TransformAction);
        break;
      case 'moveWithAnchor':
        this.handleMoveWithAnchor(action as MoveWithAnchorAction);
        break;
      case 'repeatModule':
        this.handleRepeatModule(action as RepeatModuleAction);
        break;
      case 'reflowLayout':
        this.handleReflowLayout(action as ReflowLayoutAction);
        break;
      case 'stretchGeometry':
        this.handleStretchGeometry(action as StretchGeometryAction);
        break;
      default:
        // In a real application, you might want better error handling here.
        console.warn(`Unsupported action type: ${(action as any).type}`);
        break;
    }
  }

  private handleStretchGeometry(action: StretchGeometryAction) {
    const { target, axis, scaleExpr } = action;
    const scale = this.resolve(scaleExpr) as number;
    for (const targetId of target) {
        this.scene.stretchNode(targetId, axis, scale);
    }
  }

  private handleReflowLayout(action: ReflowLayoutAction) {
    const { target, layoutMode, spacing: spacingOrExpr, footprintExpr } = action;
    const spacing = this.resolve(spacingOrExpr || 0.2) as number;

    if (layoutMode === 'linear') {
        const totalWidth = (target.length - 1) * spacing;
        const startOffset = -totalWidth / 2;

        for (let i = 0; i < target.length; i++) {
            const targetId = target[i];
            const newPosition: Vec3 = [startOffset + i * spacing, 0, 0];
            this.scene.setNodePosition(targetId, newPosition);
        }
    } else if (layoutMode === 'corners' && footprintExpr) {
        const footprint = {
            x: this.resolve(footprintExpr.x) as number,
            z: this.resolve(footprintExpr.z) as number,
        };
        const halfX = footprint.x / 2;
        const halfZ = footprint.z / 2;
        const corners: Vec3[] = [
            [-halfX, 0, -halfZ],
            [halfX, 0, -halfZ],
            [-halfX, 0, halfZ],
            [halfX, 0, halfZ],
        ];

        for (let i = 0; i < Math.min(target.length, 4); i++) {
            this.scene.setNodePosition(target[i], corners[i]);
        }
    } else if (layoutMode === 'grid' && footprintExpr) {
        const footprint = {
            x: this.resolve(footprintExpr.x) as number,
            z: this.resolve(footprintExpr.z) as number,
        };
        const gridSpacing = this.resolve(spacingOrExpr || 1) as number;
        const cols = Math.floor(footprint.x / gridSpacing);
        
        if (cols === 0) return;

        let targetIndex = 0;
        let row = 0;
        while(targetIndex < target.length) {
            const col = targetIndex % cols;
            const x = -footprint.x / 2 + gridSpacing / 2 + col * gridSpacing;
            const z = -footprint.z / 2 + gridSpacing / 2 + row * gridSpacing;
            this.scene.setNodePosition(target[targetIndex], [x, 0, z]);
            targetIndex++;
            if (targetIndex % cols === 0) {
                row++;
            }
        }
    }
  }

  private handleRepeatModule(action: RepeatModuleAction) {
    const { prefabId, axis, mode = 'fit', moduleLength: moduleLengthExpr = 0.2, spacing: initialSpacing = 0, countExpr, offsetExpr, resultKey, targetContainer } = action;
    
    // This is a bit of a hack to find the dimension field associated with the repeat.
    // A more robust solution would be to have an explicit dimension field reference.
    const dimensionField = this.config.fields.find(f => (f as any).axes?.includes(axis)) as Field | undefined;
    if (!dimensionField) return;
    const fieldValue = this.fields[dimensionField.id];

    const moduleLength = this.resolve(moduleLengthExpr) as number;

    let count = 0;
    let spacing = this.resolve(initialSpacing) as number;

    if (countExpr) {
        count = this.resolve(countExpr);
    } else {
        if (mode === 'fixed' && (moduleLength + spacing) > 0) {
            count = Math.floor(fieldValue / (moduleLength + spacing));
        } else if (moduleLength > 0) {
            count = Math.floor(fieldValue / moduleLength);
        }
    }
    
    if (mode === 'fit' && count > 1) {
        spacing = (fieldValue - (count * moduleLength)) / (count - 1);
    }

    if (resultKey) {
        this.derived[resultKey] = count;
    }

    const instances = this.scene.spawnInstances(prefabId, count);
    
    let baseStartOffset = 0;
    if (mode === 'fit') {
        baseStartOffset = -fieldValue / 2 + moduleLength / 2;
    } else { // mode === 'fixed'
        const totalSize = count * moduleLength + (count > 1 ? (count - 1) * spacing : 0);
        baseStartOffset = -totalSize / 2 + moduleLength / 2;
    }

    const offset = offsetExpr ? this.resolve(offsetExpr) : 0;
    const startOffset = baseStartOffset + offset;

    for (let i = 0; i < instances.length; i++) {
        const instance = instances[i];
        const position = [0, 0, 0] as Vec3;
        position[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] = startOffset + i * (moduleLength + spacing);
        this.scene.updateInstancePosition(instance.id, position);
        if (targetContainer) {
            this.scene.setParent(instance.id, targetContainer);
        }
    }
  }

  private handleScaleByDimension(action: ScaleByDimensionAction, fieldId:string) {
    const base = this.scene.getAssetMetadata(action.baseAssetId);
    if (!base) return;

    const baseRef = base.scaleReference || { width: 1, height: 1, depth: 1 };
    
    for (const targetId of action.target) {
        const node = this.scene.getNode(targetId);
        if (node) {
            const currentScale = [...node.scale];
            const newScale: Vec3 = [...currentScale];

            if (action.axes.includes("x")) {
                const fieldDef = this.config.fields.find(f => (f as any).axes?.includes('x')) as (Field & { axes?: ('x'|'y'|'z')[] }) | undefined;
                if (fieldDef) {
                    const fieldVal = this.fields[fieldDef.id];
                    newScale[0] = fieldVal / (baseRef.width || 1);
                }
            }
            if (action.axes.includes("y")) {
                const fieldDef = this.config.fields.find(f => (f as any).axes?.includes('y')) as (Field & { axes?: ('x'|'y'|'z')[] }) | undefined;
                if (fieldDef) {
                    const fieldVal = this.fields[fieldDef.id];
                    newScale[1] = fieldVal / (baseRef.height || 1);
                }
            }
            if (action.axes.includes("z")) {
                const fieldDef = this.config.fields.find(f => (f as any).axes?.includes('z')) as (Field & { axes?: ('x'|'y'|'z')[] }) | undefined;
                if (fieldDef) {
                    const fieldVal = this.fields[fieldDef.id];
                    newScale[2] = fieldVal / (baseRef.depth || 1);
                }
            }

            this.scene.scaleNode(targetId, newScale, action.anchor);
        }
    }
  }

  private handleTransform(action: TransformAction) {
    let translate = action.translate ? this.resolve(action.translate) : undefined;
    const rotate = action.rotate ? this.resolve(action.rotate) : undefined;
    const scale = action.scale ? this.resolve(action.scale) : undefined;
    
    if (typeof translate === 'number') {
        translate = [translate, 0, 0];
    }

    for (const targetId of action.target) {
        this.scene.transformNode(targetId, translate, rotate, scale, action.anchor);
    }
  }

  private handleMoveWithAnchor(action: MoveWithAnchorAction) {
    const fromAssetId = action.fromAnchor.split('.')[0];
    const toAssetId = action.toAnchor.split('.')[0];
    const fromAnchorName = action.fromAnchor.split('.')[1];
    const toAnchorName = action.toAnchor.split('.')[1];

    const fromPos = this.scene.getAnchorPosition(fromAssetId, fromAnchorName);
    const toPos = this.scene.getAnchorPosition(toAssetId, toAnchorName);
    const offset = action.offset ? this.resolve(action.offset) : [0, 0, 0];
  
    const delta: Vec3 = [
      toPos[0] - fromPos[0] + offset[0],
      toPos[1] - fromPos[1] + offset[1],
      toPos[2] - fromPos[2] + offset[2],
    ];
  
    for (const targetId of action.target) {
      this.scene.moveNode(targetId, delta);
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
