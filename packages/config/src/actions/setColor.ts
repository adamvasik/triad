import { SceneAdapter } from '../engine';
import { SetColorAction } from '../types';
import { logger } from '../logger';

/**
 * Sets the color of a target node.
 * @param scene The scene adapter to apply the changes to.
 * @param targets The IDs of the target nodes.
 * @param color The color to set.
 */
export function setColor(
  scene: SceneAdapter,
  targets: string[],
  color: string
) {
  logger.log('setColor', { targets, color });
  scene.setColor(targets, color);
}
