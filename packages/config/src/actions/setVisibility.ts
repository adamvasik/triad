import { SceneAdapter } from "../engine";

/**
 * Sets the visibility of a target node.
 * @param scene The scene adapter to apply the changes to.
 * @param targets The IDs of the target nodes.
 * @param value The visibility value to set.
 */
export function setVisibility(
  scene: SceneAdapter,
  targets: string[],
  value: boolean,
) {
  scene.setVisibility(targets, value);
}
