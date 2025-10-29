import { TransformAction } from "../types";
import { SceneAdapter } from "../engine";
import { BindingEngine } from "../engine";

/**
 * Applies a transformation (translate, rotate, scale) to a target node.
 * @param action The transform action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param resolve A function to resolve expressions and values.
 */
export function handleTransform(
  this: BindingEngine,
  action: TransformAction,
  scene: SceneAdapter,
  resolve: (valOrExpr: any, context?: any) => any,
) {
  let translate = action.translate ? resolve(action.translate) : undefined;
  const rotate = action.rotate ? resolve(action.rotate) : undefined;
  const scale = action.scale ? resolve(action.scale) : undefined;

  if (typeof translate === "number") {
    translate = [translate, 0, 0];
  }

  for (const targetId of action.target) {
    scene.transformNode(targetId, translate, rotate, scale, action.anchor);
  }
}
