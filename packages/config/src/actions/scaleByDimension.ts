import { ScaleByDimensionAction } from '../types';
import { SceneAdapter } from '../engine';
import { BindingEngine } from '../engine';
import { logger } from '../logger';

/**
 * Scales a target node based on a dimension field and the base asset's metadata.
 * This ensures that scaling is consistent and predictable.
 * @param action The scaleByDimension action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param fieldId The ID of the field that triggered this action.
 */
export function handleScaleByDimension(
  this: BindingEngine,
  action: ScaleByDimensionAction,
  scene: SceneAdapter,
  fieldId: string
) {
  logger.log('handleScaleByDimension', { action, fieldId });
  const { target, baseAssetId, axes, anchor } = action;
  const asset = scene.getAssetMetadata(baseAssetId);
  if (!asset || !asset.scaleReference) {
    logger.warn('Asset or scale reference not found', { baseAssetId });
    return;
  }

  const fieldValue = this.fields[fieldId];
  if (typeof fieldValue !== 'number') {
    logger.warn('Field value is not a number', { fieldId, fieldValue });
    return;
  }
  logger.log('fieldValue', { fieldValue });

  const baseScale = asset.scaleReference;
  const newScale = {
    x:
      axes.includes('x') && baseScale.width && baseScale.width !== 0
        ? fieldValue / baseScale.width
        : 1,
    y:
      axes.includes('y') && baseScale.height && baseScale.height !== 0
        ? fieldValue / baseScale.height
        : 1,
    z:
      axes.includes('z') && baseScale.depth && baseScale.depth !== 0
        ? fieldValue / baseScale.depth
        : 1,
  };
  logger.log('newScale', { newScale });

  for (const targetId of target) {
    const originalNode = scene.getNode(targetId);
    if (!originalNode) {
      logger.warn('Node not found', { targetId });
      continue;
    }

    const currentScale = originalNode.scale as
      | [number, number, number]
      | { x: number; y: number; z: number }
      | undefined;
    const readAxis = (idx: 0 | 1 | 2, axis: 'x' | 'y' | 'z'): number => {
      if (!currentScale) return 1;
      if (Array.isArray(currentScale)) {
        return typeof currentScale[idx] === 'number' ? currentScale[idx] : 1;
      }
      return typeof currentScale[axis] === 'number' ? currentScale[axis] : 1;
    };

    const scaleVec: [number, number, number] = [
      axes.includes('x') ? newScale.x : readAxis(0, 'x'),
      axes.includes('y') ? newScale.y : readAxis(1, 'y'),
      axes.includes('z') ? newScale.z : readAxis(2, 'z'),
    ];

    logger.log('scaleNode', { targetId, scaleVec, anchor });
    scene.scaleNode(targetId, scaleVec, anchor);
  }
}

