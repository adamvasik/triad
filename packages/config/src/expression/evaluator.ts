import { Expression } from '../types';
import { sum, round, if_ as if_, clamp } from './functions';

interface EvaluationContext {
  fields: Record<string, any>;
  derived?: Record<string, any>;
  constants?: Record<string, any>;
}

const getVariable = (path: string, context: EvaluationContext): any => {
  const parts = path.split('.');
  let current: any = context;
  for (const part of parts) {
    if (current === null || typeof current !== 'object' || !(part in current)) {
      // Return null if path is invalid, which is a "falsy" value in JS
      return null;
    }
    current = current[part];
  }
  return current;
};

export function evaluate(expr: Expression, context: EvaluationContext): any {
  // Handle literals - they are not objects
  if (expr === null || typeof expr !== 'object') {
    return expr;
  }

  // Arrays are not valid operations in our spec
  if (Array.isArray(expr)) {
    throw new Error('Invalid expression format: array cannot be an operator.');
  }

  // The first key is the operator
  const op = Object.keys(expr)[0];
  const args = (expr as any)[op];

  // Handle variable access: { "var": "path.to.value" }
  if (op === 'var') {
    const path = typeof args === 'string' ? args : evaluate(args[0], context);
    return getVariable(path, context);
  }

  // Recursively evaluate the arguments
  const evaluatedArgs = Array.isArray(args) ? args.map(arg => evaluate(arg, context)) : [];

  switch (op) {
    // Arithmetic Operators
    case '+':
      return sum(...evaluatedArgs);
    case '-':
      if (evaluatedArgs.length === 1) return -evaluatedArgs[0];
      return evaluatedArgs[0] - evaluatedArgs[1];
    case '*':
      return evaluatedArgs.reduce((acc, val) => acc * val, 1);
    case '/':
      if (evaluatedArgs[1] === 0) throw new Error('Division by zero is not allowed.');
      return evaluatedArgs[0] / evaluatedArgs[1];
    case 'pow':
        return Math.pow(evaluatedArgs[0], evaluatedArgs[1]);

    // Comparison Operators
    case '==':
      return evaluatedArgs[0] == evaluatedArgs[1]; // Using loose equality
    case '!=':
      return evaluatedArgs[0] != evaluatedArgs[1]; // Using loose inequality
    case '>':
      return evaluatedArgs[0] > evaluatedArgs[1];
    case '<':
      return evaluatedArgs[0] < evaluatedArgs[1];

    // Logical Operators
    case 'and':
      return evaluatedArgs.every(Boolean);
    case 'or':
      return evaluatedArgs.some(Boolean);
    case 'not':
      return !evaluatedArgs[0];

    // Conditional (if/then/else)
    case 'if':
        return if_(evaluatedArgs[0], evaluatedArgs[1], evaluatedArgs[2]);

    // Math functions
    case 'min':
        return Math.min(...evaluatedArgs);
    case 'max':
        return Math.max(...evaluatedArgs);
    case 'round':
        return round(evaluatedArgs[0], evaluatedArgs[1]);
    case 'clamp':
        return clamp(evaluatedArgs[0], evaluatedArgs[1], evaluatedArgs[2]);
    case 'floor':
        return Math.floor(evaluatedArgs[0]);


    default:
      throw new Error(`Unsupported operator: ${op}`);
  }
}