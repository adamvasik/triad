import { RepeatModuleAction, Expression } from '../types';
import { SceneAdapter, Vec3 } from '../engine';
import { BindingEngine } from '../engine';
import { logger } from '../logger';

const MAX_REPEAT_INSTANCES = 500;
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Spawns a number of instances of a prefab and arranges them along a specified axis.
 * The number of instances can be determined by a fixed count or by fitting them into a given dimension.
 */
export function handleRepeatModule(
  this: BindingEngine,
  action: RepeatModuleAction,
  scene: SceneAdapter,
  resolve: <T>(valOrExpr: Expression) => T,
) {
  logger.log('handleRepeatModule', { action });
  const {
    prefabId,
    axis,
    mode = 'fit',
    moduleLength: moduleLengthExpr = 0.2,
    spacing: initialSpacing = 0,
    countExpr,
    availableSpanExpr,
    offsetExpr,
    resultKey,
    targetContainer,
  } = action;

  const fieldValue = availableSpanExpr ? resolve<number>(availableSpanExpr) : 0;
  if (!countExpr && (!fieldValue || !Number.isFinite(fieldValue) || fieldValue <= 0)) {
    logger.warn('Available span not resolved', { availableSpanExpr });
    return;
  }

  const rawModuleLength = resolve(moduleLengthExpr) as number;
  const moduleLength =
    typeof rawModuleLength === 'number' && Number.isFinite(rawModuleLength) && rawModuleLength > 0
      ? rawModuleLength
      : 0.2;

  let count = 0;
  let rawSpacing = resolve(initialSpacing) as number;
  let spacing =
    typeof rawSpacing === 'number' && Number.isFinite(rawSpacing) ? rawSpacing : 0;

  if (countExpr) {
    const resolvedCount = Number(resolve(countExpr));
    count = Number.isFinite(resolvedCount)
      ? Math.max(0, Math.min(MAX_REPEAT_INSTANCES, Math.floor(resolvedCount)))
      : 0;
  } else {
    if (mode === 'fixed' && moduleLength + spacing > 0) {
      count = Math.floor(fieldValue / (moduleLength + spacing));
    } else if (mode === 'fit' && moduleLength > 0) {
      count = Math.round(fieldValue / moduleLength);
      if (count > 1 && count * moduleLength > fieldValue) {
        count = Math.max(1, Math.floor(fieldValue / moduleLength));
      }
    } else if (moduleLength > 0) {
      count = Math.floor(fieldValue / moduleLength);
    }
    count = Math.max(0, Math.min(MAX_REPEAT_INSTANCES, count));
  }

  if (mode === 'fit' && count > 1 && fieldValue > 0) {
    spacing = Math.max(0, (fieldValue - count * moduleLength) / (count - 1));
  }

  if (resultKey && !BLOCKED_KEYS.has(resultKey)) {
    this.derived[resultKey] = count;
    if (resultKey.startsWith('derived.')) {
      const bareKey = resultKey.slice('derived.'.length);
      if (bareKey && !BLOCKED_KEYS.has(bareKey)) {
        this.derived[bareKey] = count;
      }
    }
  }

  const instances = scene.spawnInstances(prefabId, count);

  let baseStartOffset = 0;
  if (mode === 'fit' && fieldValue > 0) {
    baseStartOffset = -fieldValue / 2 + moduleLength / 2;
  } else {
    const totalSize = count * moduleLength + (count > 1 ? (count - 1) * spacing : 0);
    baseStartOffset = -totalSize / 2 + moduleLength / 2;
  }

  const rawOffset = offsetExpr ? resolve<number>(offsetExpr) : 0;
  const offset = typeof rawOffset === 'number' && Number.isFinite(rawOffset) ? rawOffset : 0;
  const startOffset = baseStartOffset + offset;

  for (let i = 0; i < instances.length; i++) {
    const instance = instances[i];
    const position = [0, 0, 0] as Vec3;
    position[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] =
      startOffset + i * (moduleLength + spacing);
    scene.updateInstancePosition(instance.id, position);
    if (targetContainer) {
      scene.setParent(instance.id, targetContainer);
    }
  }
}
