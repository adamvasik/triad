import { Expression } from './types';
import { round, clamp } from './functions';

interface EvaluationContext {
  fields: Record<string, any>;
  derived?: Record<string, any>;
  constants?: Record<string, any>;
}

interface EvalState {
  ops: number;
}

const MAX_DEPTH = 64;
const MAX_OPS = 10_000;
const BLOCKED_PROPS = new Set(['__proto__', 'constructor', 'prototype']);

const getVariable = (path: string, context: EvaluationContext): any => {
  if (typeof path !== 'string' || path.length === 0) {
    return null;
  }
  const parts = path.split('.');
  let current: any = context;
  for (const part of parts) {
    if (
      BLOCKED_PROPS.has(part) ||
      current === null ||
      typeof current !== 'object' ||
      !Object.prototype.hasOwnProperty.call(current, part)
    ) {
      return null;
    }
    current = current[part];
  }
  return current;
};

function evaluateInternal(
  expr: Expression,
  context: EvaluationContext,
  depth: number,
  state: EvalState,
): any {
  if (depth > MAX_DEPTH) {
    throw new Error('Expression complexity limit exceeded (max depth).');
  }
  state.ops += 1;
  if (state.ops > MAX_OPS) {
    throw new Error('Expression complexity limit exceeded (max operations).');
  }

  // Handle literals - they are not objects
  if (expr === null || typeof expr !== 'object') {
    return expr;
  }

  // Arrays are not valid operations in our spec
  if (Array.isArray(expr)) {
    throw new Error('Invalid expression format: array cannot be an operator.');
  }

  const keys = Object.keys(expr);
  if (keys.length === 0) {
    throw new Error('Invalid expression format: empty operator object.');
  }
  const op = keys[0];
  const args = (expr as any)[op];

  // Handle variable access: { "var": "path.to.value" }
  if (op === 'var') {
    const path =
      typeof args === 'string'
        ? args
        : Array.isArray(args)
        ? evaluateInternal(args[0], context, depth + 1, state)
        : evaluateInternal(args, context, depth + 1, state);
    return typeof path === 'string' ? getVariable(path, context) : null;
  }

  // Short-circuiting operators MUST NOT eagerly evaluate all branches
  if (op === 'if') {
    const rawArgs = Array.isArray(args) ? args : [];
    const cond = evaluateInternal(rawArgs[0] ?? null, context, depth + 1, state);
    if (cond) {
      return evaluateInternal(rawArgs[1] ?? null, context, depth + 1, state);
    }
    return evaluateInternal(rawArgs[2] ?? null, context, depth + 1, state);
  }

  if (op === 'and') {
    const rawArgs = Array.isArray(args) ? args : [];
    for (const arg of rawArgs) {
      if (!evaluateInternal(arg, context, depth + 1, state)) {
        return false;
      }
    }
    return true;
  }

  if (op === 'or') {
    const rawArgs = Array.isArray(args) ? args : [];
    for (const arg of rawArgs) {
      if (evaluateInternal(arg, context, depth + 1, state)) {
        return true;
      }
    }
    return false;
  }

  // Recursively evaluate arguments for eager operators
  const evaluatedArgs = Array.isArray(args)
    ? args.map((arg) => evaluateInternal(arg, context, depth + 1, state))
    : [];

  switch (op) {
    // Arithmetic Operators
    case '+':
      return evaluatedArgs.reduce((acc, val) => acc + val, 0);
    case '-':
      if (evaluatedArgs.length === 0) return 0;
      if (evaluatedArgs.length === 1) return -evaluatedArgs[0];
      return evaluatedArgs[0] - evaluatedArgs[1];
    case '*':
      return evaluatedArgs.reduce((acc, val) => acc * val, 1);
    case '/': {
      const divisor = evaluatedArgs[1];
      if (typeof divisor !== 'number' || !Number.isFinite(divisor) || divisor === 0) {
        throw new Error('Division by zero or invalid divisor is not allowed.');
      }
      return evaluatedArgs[0] / divisor;
    }
    case '%': {
      const divisor = evaluatedArgs[1];
      if (typeof divisor !== 'number' || !Number.isFinite(divisor) || divisor === 0) {
        throw new Error('Modulo by zero or invalid divisor is not allowed.');
      }
      return evaluatedArgs[0] % divisor;
    }
    case 'pow':
      return Math.pow(evaluatedArgs[0], evaluatedArgs[1]);

    // Comparison Operators
    case '==':
      return evaluatedArgs[0] == evaluatedArgs[1];
    case '!=':
      return evaluatedArgs[0] != evaluatedArgs[1];
    case '===':
      return evaluatedArgs[0] === evaluatedArgs[1];
    case '!==':
      return evaluatedArgs[0] !== evaluatedArgs[1];
    case '>':
      return evaluatedArgs[0] > evaluatedArgs[1];
    case '>=':
      return evaluatedArgs[0] >= evaluatedArgs[1];
    case '<':
      return evaluatedArgs[0] < evaluatedArgs[1];
    case '<=':
      return evaluatedArgs[0] <= evaluatedArgs[1];

    // Logical Operators
    case 'not':
      return !evaluatedArgs[0];

    // Math functions
    case 'min':
      if (evaluatedArgs.length === 0) return Infinity;
      return evaluatedArgs.reduce((a, b) => (b < a ? b : a), evaluatedArgs[0]);
    case 'max':
      if (evaluatedArgs.length === 0) return -Infinity;
      return evaluatedArgs.reduce((a, b) => (b > a ? b : a), evaluatedArgs[0]);
    case 'round':
      return round(evaluatedArgs[0], evaluatedArgs[1]);
    case 'clamp':
      return clamp(evaluatedArgs[0], evaluatedArgs[1], evaluatedArgs[2]);
    case 'floor':
      return Math.floor(evaluatedArgs[0]);
    case 'ceil':
      return Math.ceil(evaluatedArgs[0]);
    case 'abs':
      return Math.abs(evaluatedArgs[0]);

    default:
      throw new Error(`Unsupported operator: ${op}`);
  }
}

export function evaluate(expr: Expression, context: EvaluationContext): any {
  return evaluateInternal(expr, context, 0, { ops: 0 });
}
