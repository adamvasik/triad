import { ReflowLayoutAction, Expression } from '../types';
import { SceneAdapter, Vec3 } from '../engine';
import { logger } from '../logger';

/**
 * Arranges a set of target nodes in a specified layout pattern.
 * Supports linear, grid, and corner-based layouts.
 */
export function handleReflowLayout(
  action: ReflowLayoutAction,
  scene: SceneAdapter,
  resolve: <T>(valOrExpr: Expression) => T,
) {
  logger.log('handleReflowLayout', { action });
  const {
    target,
    layoutMode,
    spacing: spacingOrExpr,
    footprintExpr,
  } = action;
  const resolvedSpacing = resolve(spacingOrExpr ?? 0.2) as number;
  const spacing =
    typeof resolvedSpacing === 'number' && Number.isFinite(resolvedSpacing)
      ? resolvedSpacing
      : 0.2;

  if (layoutMode === 'linear') {
    const totalWidth = (target.length - 1) * spacing;
    const startOffset = -totalWidth / 2;

    for (let i = 0; i < target.length; i++) {
      const targetId = target[i];
      const newPosition: Vec3 = [startOffset + i * spacing, 0, 0];
      scene.setNodePosition(targetId, newPosition);
    }
  } else if (layoutMode === 'corners' && footprintExpr) {
    const footprint = {
      x: resolve(footprintExpr.x) as number,
      z: resolve(footprintExpr.z) as number,
    };
    const halfX = footprint.x / 2;
    const halfZ = footprint.z / 2;
    const corners: Vec3[] = [
      [-halfX, 0, -halfZ],
      [halfX, 0, -halfZ],
      [-halfX, 0, halfZ],
      [halfX, 0, halfZ],
    ];

    for (let i = 0; i < Math.min(target.length, 4); i++) {
      scene.setNodePosition(target[i], corners[i]);
    }
  } else if (layoutMode === 'grid' && footprintExpr) {
    const footprint = {
      x: resolve(footprintExpr.x) as number,
      z: resolve(footprintExpr.z) as number,
    };
    const resolvedGridSpacing = resolve(spacingOrExpr ?? 1) as number;
    const gridSpacing =
      typeof resolvedGridSpacing === 'number' && Number.isFinite(resolvedGridSpacing)
        ? resolvedGridSpacing
        : 1;

    if (!Number.isFinite(footprint.x) || !Number.isFinite(footprint.z) || gridSpacing <= 0) {
      return;
    }

    const cols = Math.floor(footprint.x / gridSpacing);
    if (cols <= 0) return;

    let targetIndex = 0;
    let row = 0;
    while (targetIndex < target.length) {
      const col = targetIndex % cols;
      const x = -footprint.x / 2 + gridSpacing / 2 + col * gridSpacing;
      const z = -footprint.z / 2 + gridSpacing / 2 + row * gridSpacing;
      scene.setNodePosition(target[targetIndex], [x, 0, z]);
      targetIndex++;
      if (targetIndex % cols === 0) {
        row++;
      }
    }
  }
}
