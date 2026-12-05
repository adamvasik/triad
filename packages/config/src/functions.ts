/**
 * A collection of standard mathematical and logical functions that can be used in expressions.
 * These are intended to be safe and deterministic.
 */

export const sum = (...numbers: number[]): number => {
  return numbers.reduce((acc, val) => acc + val, 0);
};

export const round = (num: number, decimals: number = 0): number => {
  const safeDecimals =
    typeof decimals === 'number' && Number.isFinite(decimals)
      ? Math.max(0, Math.min(12, Math.trunc(decimals)))
      : 0;
  const factor = Math.pow(10, safeDecimals);
  return Math.round(num * factor) / factor;
};

export const if_ = (condition: any, thenVal: any, elseVal: any): any => {
  return condition ? thenVal : elseVal;
};

export const clamp = (val: number, min: number, max: number): number => {
  return Math.min(Math.max(val, min), max);
};
