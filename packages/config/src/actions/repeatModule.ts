import { RepeatModuleAction, Field } from "../types";
import { SceneAdapter, Vec3 } from "../engine";
import { BindingEngine } from "../engine";

/**
 * Spawns a number of instances of a prefab and arranges them along a specified axis.
 * The number of instances can be determined by a fixed count or by fitting them into a given dimension.
 * @param action The repeatModule action configuration.
 * @param scene The scene adapter to apply the changes to.
 * @param resolve A function to resolve expressions and values.
 */
export function handleRepeatModule(
  this: BindingEngine,
  action: RepeatModuleAction,
  scene: SceneAdapter,
  resolve: (valOrExpr: any) => any,
) {
  const {
    prefabId,
    axis,
    mode = "fit",
    moduleLength: moduleLengthExpr = 0.2,
    spacing: initialSpacing = 0,
    countExpr,
    offsetExpr,
    resultKey,
    targetContainer,
  } = action;

  // This is a bit of a hack to find the dimension field associated with the repeat.
  // A more robust solution would be to have an explicit dimension field reference.
  const dimensionField = this.config.fields.find((f) =>
    (f as any).axes?.includes(axis),
  ) as Field | undefined;
  if (!dimensionField) return;
  const fieldValue = this.fields[dimensionField.id];

  const moduleLength = resolve(moduleLengthExpr) as number;

  let count = 0;
  let spacing = resolve(initialSpacing) as number;

  if (countExpr) {
    count = resolve(countExpr);
  } else {
    if (mode === "fixed" && moduleLength + spacing > 0) {
      count = Math.floor(fieldValue / (moduleLength + spacing));
    } else if (moduleLength > 0) {
      count = Math.floor(fieldValue / moduleLength);
    }
  }

  if (mode === "fit" && count > 1) {
    spacing = (fieldValue - count * moduleLength) / (count - 1);
  }

  if (resultKey) {
    this.derived[resultKey] = count;
  }

  const instances = scene.spawnInstances(prefabId, count);

  let baseStartOffset = 0;
  if (mode === "fit") {
    baseStartOffset = -fieldValue / 2 + moduleLength / 2;
  } else {
    // mode === 'fixed'
    const totalSize =
      count * moduleLength + (count > 1 ? (count - 1) * spacing : 0);
    baseStartOffset = -totalSize / 2 + moduleLength / 2;
  }

  const offset = offsetExpr ? resolve(offsetExpr) : 0;
  const startOffset = baseStartOffset + offset;

  for (let i = 0; i < instances.length; i++) {
    const instance = instances[i];
    const position = [0, 0, 0] as Vec3;
    position[axis === "x" ? 0 : axis === "y" ? 1 : 2] =
      startOffset + i * (moduleLength + spacing);
    scene.updateInstancePosition(instance.id, position);
    if (targetContainer) {
      scene.setParent(instance.id, targetContainer);
    }
  }
}
