import { evaluate } from '../evaluator';
import { Expression } from '../types';

describe('Expression Evaluator', () => {
  it('should evaluate basic arithmetic expressions', () => {
    expect(evaluate({ '+': [1, 2, 3] }, { fields: {} })).toBe(6);
    expect(evaluate({ '-': [10, 5] }, { fields: {} })).toBe(5);
    expect(evaluate({ '*': [2, 3, 4] }, { fields: {} })).toBe(24);
    expect(evaluate({ '/': [10, 2] }, { fields: {} })).toBe(5);
  });

  it('should handle nested expressions', () => {
    const expr: Expression = { '+': [{ '*': [2, 3] }, { '/': [10, 2] }] };
    expect(evaluate(expr, { fields: {} })).toBe(11);
  });

  it('should resolve variables from fields', () => {
    const expr = { '+': [{ var: 'fields.width' }, 2] };
    const context = { fields: { width: 3 } };
    expect(evaluate(expr, context)).toBe(5);
  });

  it('should resolve variables from derived values', () => {
    const expr = { '*': [{ var: 'derived.scaleCount' }, 0.2] };
    const context = { fields: {}, derived: { scaleCount: 25 } };
    expect(evaluate(expr, context)).toBe(5);
  });

    it('should evaluate power expressions', () => {
        expect(evaluate({ pow: [2, 3] }, { fields: {} })).toBe(8);
    });

    it('should evaluate min and max expressions', () => {
        expect(evaluate({ min: [1, 2, 3, 4, 5] }, { fields: {} })).toBe(1);
        expect(evaluate({ max: [1, 2, 3, 4, 5] }, { fields: {} })).toBe(5);
    });

    it('should evaluate round expressions', () => {
        expect(evaluate({ round: [3.14159] }, { fields: {} })).toBe(3);
        expect(evaluate({ round: [3.14159, 2] }, { fields: {} })).toBe(3.14);
    });

    it('should evaluate clamp expressions', () => {
        expect(evaluate({ clamp: [0, 1, 5] }, { fields: {} })).toBe(1);
        expect(evaluate({ clamp: [6, 1, 5] }, { fields: {} })).toBe(5);
        expect(evaluate({ clamp: [3, 1, 5] }, { fields: {} })).toBe(3);
    });

    it('should evaluate conditional expressions', () => {
        expect(evaluate({ if: [true, 'yes', 'no'] }, { fields: {} })).toBe('yes');
        expect(evaluate({ if: [false, 'yes', 'no'] }, { fields: {} })).toBe('no');
    });

  it('should handle logical operators', () => {
    expect(evaluate({ and: [true, true, false] }, { fields: {} })).toBe(false);
    expect(evaluate({ or: [true, false, false] }, { fields: {} })).toBe(true);
    expect(evaluate({ not: [true] }, { fields: {} })).toBe(false);
  });

  it('should handle comparison operators', () => {
    expect(evaluate({ '==': [1, 1] }, { fields: {} })).toBe(true);
    expect(evaluate({ '==': [1, '1'] }, { fields: {} })).toBe(true);
    expect(evaluate({ '===': [1, '1'] }, { fields: {} })).toBe(false);
    expect(evaluate({ '!=': [1, 2] }, { fields: {} })).toBe(true);
    expect(evaluate({ '>': [2, 1] }, { fields: {} })).toBe(true);
    expect(evaluate({ '>=': [2, 2] }, { fields: {} })).toBe(true);
    expect(evaluate({ '<': [1, 2] }, { fields: {} })).toBe(true);
    expect(evaluate({ '<=': [2, 2] }, { fields: {} })).toBe(true);
  });

  it('blocks prototype chain access via var', () => {
    expect(evaluate({ var: 'fields.constructor' }, { fields: { x: 1 } })).toBeNull();
    expect(evaluate({ var: 'fields.__proto__' }, { fields: { x: 1 } })).toBeNull();
    expect(evaluate({ var: 'fields.x.toString' }, { fields: { x: 1 } })).toBeNull();
  });

  it('short-circuits if, and, or and rejects null/zero division', () => {
    expect(
      evaluate(
        {
          if: [
            { '!=': [{ var: 'fields.x' }, 0] },
            { '/': [10, { var: 'fields.x' }] },
            0,
          ],
        },
        { fields: { x: 0 } },
      ),
    ).toBe(0);

    expect(
      evaluate(
        {
          and: [
            { '!=': [{ var: 'fields.x' }, 0] },
            { '>': [{ '/': [10, { var: 'fields.x' }] }, 1] },
          ],
        },
        { fields: { x: 0 } },
      ),
    ).toBe(false);

    expect(() =>
      evaluate({ '/': [10, { var: 'fields.missing' }] }, { fields: {} }),
    ).toThrow(/Division by zero/);
  });

  it('enforces max expression recursion depth', () => {
    let deep: Expression = 1;
    for (let i = 0; i < 80; i++) {
      deep = { '+': [deep, 1] };
    }
    expect(() => evaluate(deep, { fields: {} })).toThrow(/complexity limit/i);
  });
});

