import { Config, BindingAction } from './types';
import { evaluate } from './evaluator';

/**
 * An adapter interface for a generic 3D scene.
 * This allows the BindingEngine to be decoupled from any specific 3D library.
 */
export interface SceneAdapter {
  setVisibility(targets: string[], value: boolean): void;
  setColor(targets: string[], color: string): void;
}

/**
 * A mock implementation of the SceneAdapter for testing purposes.
 * It simulates a 3D scene with a simple record of nodes.
 */
export class MockScene implements SceneAdapter {
  nodes: Record<string, { visible: boolean; color: string }> = {};

  constructor(nodeIds: string[] = []) {
    for (const id of nodeIds) {
      // Initialize nodes with default values
      this.nodes[id] = { visible: true, color: '#ffffff' };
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
        this.execute(action);
      }
    }
  }

  /**
   * Executes a single binding action on the scene.
   * @param action The action to execute.
   */
  private execute(action: BindingAction) {
    switch (action.type) {
      case 'setVisibility':
        this.scene.setVisibility(action.target, this.resolve(action.value));
        break;
      case 'setColor':
        this.scene.setColor(action.target, this.resolve(action.color));
        break;
      default:
        // In a real application, you might want better error handling here.
        console.warn(`Unsupported action type: ${(action as any).type}`);
        break;
    }
  }

  /**
   * Resolves a value that could be either a literal or an expression.
   * If it's an expression object, it's evaluated; otherwise, it's returned directly.
   * @param valOrExpr The value or expression to resolve.
   * @returns The resolved value.
   */
  private resolve(valOrExpr: any): any {
    if (typeof valOrExpr === 'object' && valOrExpr !== null && !Array.isArray(valOrExpr)) {
      // It's likely an expression object, so we evaluate it.
      return evaluate(valOrExpr, { fields: this.fields });
    }
    // It's a literal value, so return it as is.
    return valOrExpr;
  }
}