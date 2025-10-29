import { ScaleByDimensionAction } from '../types';
import { SceneAdapter } from '../engine';
import { BindingEngine } from '../engine';
import { logger } from '../logger';

/**
 * Scales a target node based on a dimension field and the base asset's metadata.
 * This ensures that scaling is consistent and predictable.
 * @param action The scaleByDimension action configuration.
 * @param scene The scene adapter to apply the changes to.
 */
export function handleScaleByDimension(
  this: BindingEngine,
  action: ScaleByDimensionAction,
  scene: SceneAdapter
) {
  logger.log('handleScaleByDimension', { action });
  const { target, baseAssetId, axes, anchor } = action;
  const asset = scene.getAssetMetadata(baseAssetId);
  if (!asset || !asset.scaleReference) {
    logger.warn('Asset or scale reference not found', { baseAssetId });
    return;
  }

  const dimensionField = this.config.fields.find(
    (f) => (f as any).axes && (f as any).axes.some((ax: any) => axes.includes(ax))
  );
  if (!dimensionField) {
    logger.warn('Dimension field not found for axes', { axes });
    return;
  }
  const fieldValue = this.fields[dimensionField.id];
  logger.log('fieldValue', { fieldValue });

  const baseScale = asset.scaleReference;
  const newScale = {
    x:
      axes.includes('x') && baseScale.width
        ? fieldValue / baseScale.width
        : 1,
    y:
      axes.includes('y') && baseScale.height
        ? fieldValue / baseScale.height
        : 1,
    z:
      axes.includes('z') && baseScale.depth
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

    const scaleVec: [number, number, number] = [
      axes.includes('x') ? newScale.x : originalNode.scale[0],
      axes.includes('y') ? newScale.y : originalNode.scale[1],
      axes.includes('z') ? newScale.z : originalNode.scale[2],
    ];

    logger.log('scaleNode', { targetId, scaleVec, anchor });
    scene.scaleNode(targetId, scaleVec, anchor);
  }
}
