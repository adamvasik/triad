import { TransformAction, Expression, Vec3 } from '../types';
import { SceneAdapter } from '../engine';
import { BindingEngine } from '../engine';
import { logger } from '../logger';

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
  resolve: <T>(valOrExpr: Expression, context?: any) => T
) {
  logger.log('handleTransform', { action });
  const translate = action.translate
    ? (action.translate.map((expr) => resolve<number>(expr)) as Vec3)
    : undefined;
  const rotate = action.rotate
    ? (action.rotate.map((expr) => resolve<number>(expr)) as Vec3)
    : undefined;
  const scale = action.scale
    ? (action.scale.map((expr) => resolve<number>(expr)) as Vec3)
    : undefined;

  for (const targetId of action.target) {
    logger.log('transformNode', {
      targetId,
      translate,
      rotate,
      scale,
      anchor: action.anchor,
    });
    scene.transformNode(
      targetId,
      translate,
      rotate,
      scale,
      action.anchor
    );
  }
}
