/**
 * A collection of standard mathematical and logical functions that can be used in expressions.
 * These are intended to be safe and deterministic.
 */

/**
 * Calculates the sum of a set of numbers.
 * @param numbers The numbers to sum.
 * @returns The sum of the numbers.
 */
export const sum = (...numbers: number[]): number => {
    return numbers.reduce((acc, val) => acc + val, 0);
};

/**
 * Rounds a number to a specified number of decimal places.
 * @param num The number to round.
 * @param decimals The number of decimal places to round to.
 * @returns The rounded number.
 */
export const round = (num: number, decimals: number = 0): number => {
    const factor = Math.pow(10, decimals);
    return Math.round(num * factor) / factor;
};

/**
 * A safe implementation of an if/then/else conditional.
 * @param condition The condition to evaluate.
 * @param thenVal The value to return if the condition is true.
 * @param elseVal The value to return if the condition is false.
 * @returns The appropriate value based on the condition.
 */
export const if_ = (condition: any, thenVal: any, elseVal: any): any => {
    return condition ? thenVal : elseVal;
};

/**
 * Clamps a number between a minimum and maximum value.
 * @param val The number to clamp.
 * @param min The minimum value.
 * @param max The maximum value.
 * @returns The clamped number.
 */
export const clamp = (val: number, min: number, max: number): number => {
    return Math.min(Math.max(val, min), max);
}