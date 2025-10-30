import { MoveWithAnchorAction, Expression } from '../types';
import { SceneAdapter, Vec3 } from '../engine';
import { logger } from '../logger';

/**
 * Moves a target node based on the relative position of two anchors.
 * This is useful for snapping objects together or maintaining a consistent offset.
 * @param action The moveWithAnchor action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param resolve A function to resolve expressions and values.
 */
export function handleMoveWithAnchor(
  action: MoveWithAnchorAction,
  scene: SceneAdapter,
  resolve: <T>(valOrExpr: Expression) => T
) {
  logger.log('handleMoveWithAnchor', { action });
  const fromAssetId = action.fromAnchor.split('.')[0];
  const toAssetId = action.toAnchor.split('.')[0];
  const fromAnchorName = action.fromAnchor.split('.')[1];
  const toAnchorName = action.toAnchor.split('.')[1];

  const fromPos = scene.getAnchorPosition(fromAssetId, fromAnchorName);
  const toPos = scene.getAnchorPosition(toAssetId, toAnchorName);
  const offset = action.offset ? resolve<Vec3>(action.offset) : ([0, 0, 0] as Vec3);
  logger.log('positions', { fromPos, toPos, offset });

  const delta: Vec3 = [
    toPos[0] - fromPos[0] + offset[0],
    toPos[1] - fromPos[1] + offset[1],
    toPos[2] - fromPos[2] + offset[2],
  ];
  logger.log('delta', { delta });

  for (const targetId of action.target) {
    logger.log('moveNode', { targetId, delta });
    scene.moveNode(targetId, delta);
  }
}
