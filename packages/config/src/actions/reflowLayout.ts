import { ReflowLayoutAction } from "../types";
import { SceneAdapter, Vec3 } from "../engine";

/**
 * Arranges a set of target nodes in a specified layout pattern.
 * Supports linear, grid, and corner-based layouts.
 * @param action The reflowLayout action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param resolve A function to resolve expressions and values.
 */
export function handleReflowLayout(
  action: ReflowLayoutAction,
  scene: SceneAdapter,
  resolve: (valOrExpr: any) => any,
) {
  const {
    target,
    layoutMode,
    spacing: spacingOrExpr,
    footprintExpr,
  } = action;
  const spacing = resolve(spacingOrExpr || 0.2) as number;

  if (layoutMode === "linear") {
    const totalWidth = (target.length - 1) * spacing;
    const startOffset = -totalWidth / 2;

    for (let i = 0; i < target.length; i++) {
      const targetId = target[i];
      const newPosition: Vec3 = [startOffset + i * spacing, 0, 0];
      scene.setNodePosition(targetId, newPosition);
    }
  } else if (layoutMode === "corners" && footprintExpr) {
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
  } else if (layoutMode === "grid" && footprintExpr) {
    const footprint = {
      x: resolve(footprintExpr.x) as number,
      z: resolve(footprintExpr.z) as number,
    };
    const gridSpacing = resolve(spacingOrExpr || 1) as number;
    const cols = Math.floor(footprint.x / gridSpacing);

    if (cols === 0) return;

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
