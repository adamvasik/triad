import { StretchGeometryAction, Expression } from '../types';
import { SceneAdapter } from '../engine';

/**
 * Stretches a target node along a specified axis.
 * @param action The stretchGeometry action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param resolve A function to resolve expressions and values.
 */
export function handleStretchGeometry(
  action: StretchGeometryAction,
  scene: SceneAdapter,
  resolve: <T>(valOrExpr: Expression) => T
) {
  const { target, axis, scaleExpr } = action;
  const scale = resolve(scaleExpr) as number;
  for (const targetId of target) {
    scene.stretchNode(targetId, axis, scale);
  }
}
