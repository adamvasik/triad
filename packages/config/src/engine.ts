import {
  Config,
  BindingAction,
  ScaleByDimensionAction,
  TransformAction,
  MoveWithAnchorAction,
  AssetRef,
  Field
} from './types';
import { evaluate } from './evaluator';
import {
  MoveWithAnchorActionSchema,
  ScaleByDimensionActionSchema,
  TransformActionSchema
} from "./schema";

type Vec3 = [number, number, number];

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
  moveNode(target: string, delta: Vec3): void;
  getAssetMetadata(assetId: string): AssetRef | undefined;
  getAnchorPosition(assetId: string, anchorName: string): Vec3;
  getNode(nodeId: string): any;
}

/**
 * A mock implementation of the SceneAdapter for testing purposes.
 * It simulates a 3D scene with a simple record of nodes.
 */
export class MockScene implements SceneAdapter {
  nodes: Record<
      string,
      { visible: boolean; color: string; position: Vec3; scale: Vec3, rotation: Vec3 }
      > = {};
  assets: Record<string, AssetRef> = {};

  constructor(nodeIds: string[] = [], assets: AssetRef[] = []) {
    for (const id of nodeIds) {
      // Initialize nodes with default values
      this.nodes[id] = {
        visible: true,
        color: '#ffffff',
        position: [0, 0, 0],
        scale: [1, 1, 1],
        rotation: [0, 0, 0],
      };
    }
    for (const asset of assets) {
      this.assets[asset.id] = asset;
    }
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
}

/**
 * The core runtime engine that processes a configuration and applies bindings
 * to a scene.
 */
export class BindingEngine {
  public fields: Record<string, any> = {};

  constructor(public config: Config, public scene: SceneAdapter) {
    this.initializeDefaultFieldValues();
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

    // Find all bindings that are triggered by a change to this field
    const relevantBindings = this.config.bindings.filter(
      (b) => b.fieldId === fieldId
    );

    for (const binding of relevantBindings) {
      // If a 'when' condition exists, evaluate it. If it's false, skip this binding.
      const conditionMet = binding.when ? this.resolve(binding.when) : true;
      if (!conditionMet) {
        continue;
      }

      // Execute all actions associated with this binding
      for (const action of binding.actions) {
        this.execute(action, fieldId);
      }
    }
  }

  /**
   * Executes a single binding action on the scene.
   * @param action The action to execute.
   * @param fieldId The ID of the field that triggered this action.
   */
  private execute(action: BindingAction, fieldId: string) {
    switch (action.type) {
      case 'setVisibility':
        this.scene.setVisibility(action.target, this.resolve(action.value));
        break;
      case 'setColor':
        this.scene.setColor(action.target, this.resolve(action.color));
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
      default:
        // In a real application, you might want better error handling here.
        console.warn(`Unsupported action type: ${(action as any).type}`);
        break;
    }
  }

  private handleScaleByDimension(action: ScaleByDimensionAction, fieldId: string) {
    const base = this.scene.getAssetMetadata(action.baseAssetId);
    if (!base) return;

    const baseRef = base?.metadata?.scaleReference || { width: 1, height: 1, depth: 1 };
    const node = this.scene.getNode(action.target[0]);
    if (!node) return;

    const fieldVal = this.fields[fieldId];
    const factorX = action.axes.includes("x") ? fieldVal / (baseRef.width || 1) : 1;
    const factorY = action.axes.includes("y") ? fieldVal / (baseRef.height || 1) : 1;
    const factorZ = action.axes.includes("z") ? fieldVal / (baseRef.depth || 1) : 1;

    this.scene.scaleNode(action.target[0], [factorX, factorY, factorZ], action.anchor);
  }

  private handleTransform(action: TransformAction) {
    const translate = action.translate ? this.resolve(action.translate) : undefined;
    const rotate = action.rotate ? this.resolve(action.rotate) : undefined;
    const scale = action.scale ? this.resolve(action.scale) : undefined;

    for (const targetId of action.target) {
      this.scene.transformNode(targetId, translate, rotate, scale, action.anchor);
    }
  }

  private handleMoveWithAnchor(action: MoveWithAnchorAction) {
    const fromAsset = this.config.assets.find(a => a.anchors && a.anchors[action.fromAnchor]);
    const toAsset = this.config.assets.find(a => a.anchors && a.anchors[action.toAnchor]);

    if (!fromAsset || !toAsset) return;

    const fromPos = this.scene.getAnchorPosition(fromAsset.id, action.fromAnchor);
    const toPos = this.scene.getAnchorPosition(toAsset.id, action.toAnchor);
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
  private resolve(valOrExpr: any): any {
    if (Array.isArray(valOrExpr)) {
      return valOrExpr.map(item => this.resolve(item));
    }
    if (typeof valOrExpr === 'object' && valOrExpr !== null) {
      // It's likely an expression object, so we evaluate it.
      return evaluate(valOrExpr, { fields: this.fields });
    }
    // It's a literal value, so return it as is.
    return valOrExpr;
  }
}