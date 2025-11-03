import { RepeatModuleAction, Field, Expression } from "../types";
import { SceneAdapter, Vec3 } from "../engine";
import { BindingEngine } from "../engine";
import { logger } from "../logger";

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
    resolve: <T>(valOrExpr: Expression) => T
) {
    logger.log("handleRepeatModule", { action });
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
        (f as any).axes?.includes(axis)
    ) as Field | undefined;
    if (!dimensionField) {
        logger.warn("Dimension field not found for axis", { axis });
        console.error("Dimension field not found for axis", { axis });
        return;
    }
    const fieldValue = this.fields[dimensionField.id];
    logger.log("fieldValue", { fieldValue });
    console.log("fieldValue", { fieldValue });

    const moduleLength = resolve(moduleLengthExpr) as number;

    let count = 0;
    let spacing = resolve(initialSpacing) as number;

    if (countExpr) {
        count = resolve(countExpr);
    } else {
        if (mode === "fixed" && moduleLength + spacing > 0) {
            count = Math.floor(fieldValue / (moduleLength + spacing));
        } else if (mode === "fit" && moduleLength > 0) {
            count = Math.round(fieldValue / moduleLength);
        } else if (moduleLength > 0) {
            count = Math.floor(fieldValue / moduleLength);
        }
    }
    logger.log("count", { count });
    logger.log("spacing", { spacing });

    if (mode === "fit" && count > 1) {
        spacing = (fieldValue - count * moduleLength) / (count - 1);
    }

    if (resultKey) {
        this.derived[resultKey] = count;
    }

    const instances = scene.spawnInstances(prefabId, count);
    logger.log("spawnInstances", { prefabId, count, instances });

    let baseStartOffset = 0;
    if (mode === "fit") {
        baseStartOffset = -fieldValue / 2 + moduleLength / 2;
    } else {
        // mode === 'fixed'
        const totalSize =
            count * moduleLength + (count > 1 ? (count - 1) * spacing : 0);
        baseStartOffset = -totalSize / 2 + moduleLength / 2;
    }

    const offset = offsetExpr ? resolve<number>(offsetExpr) : 0;
    const startOffset = baseStartOffset + offset;
    logger.log("offsets", { baseStartOffset, offset, startOffset });

    for (let i = 0; i < instances.length; i++) {
        const instance = instances[i];
        const position = [0, 0, 0] as Vec3;
        position[axis === "x" ? 0 : axis === "y" ? 1 : 2] =
            startOffset + i * (moduleLength + spacing);
        logger.log("updateInstancePosition", { id: instance.id, position });
        scene.updateInstancePosition(instance.id, position);
        if (targetContainer) {
            logger.log("setParent", {
                childId: instance.id,
                parentId: targetContainer,
            });
            scene.setParent(instance.id, targetContainer);
        }
    }
}
