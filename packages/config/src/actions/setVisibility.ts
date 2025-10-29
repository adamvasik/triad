import { SceneAdapter } from '../engine';
import { SetVisibilityAction } from '../types';
import { logger } from '../logger';

/**
 * Sets the visibility of a target node.
 * @param scene The scene adapter to apply the changes to.
 * @param targets The IDs of the target nodes.
 * @param value The visibility value to set.
 */
export function setVisibility(
  scene: SceneAdapter,
  targets: string[],
  value: boolean
) {
  logger.log('setVisibility', { targets, value });
  scene.setVisibility(targets, value);
}
