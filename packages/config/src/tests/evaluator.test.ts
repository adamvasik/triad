import { evaluate } from '../evaluator';

describe('Expression Evaluator', () => {
  const context = {
    fields: {
      width: 10,
      height: 5,
      name: 'test',
      isPremium: true,
      isBasic: false,
      color: '#ff0000',
    },
  };

  describe('Literals', () => {
    it('should return numeric literals', () => {
      expect(evaluate(123, context)).toBe(123);
    });

    it('should return string literals', () => {
      expect(evaluate('hello', context)).toBe('hello');
    });

    it('should return boolean literals', () => {
      expect(evaluate(true, context)).toBe(true);
    });
  });

  describe('Variable Access', () => {
    it('should access a top-level field value', () => {
      const expr: any = { var: 'fields.width' };
      expect(evaluate(expr, context)).toBe(10);
    });

    it('should return null for a non-existent path', () => {
      const expr: any = { var: 'fields.nonexistent.path' };
      expect(evaluate(expr, context)).toBeNull();
    });
  });

  describe('Arithmetic Operators', () => {
    it('should evaluate addition', () => {
      const expr: any = { '+': [{ var: 'fields.width' }, 5] };
      expect(evaluate(expr, context)).toBe(15);
    });

    it('should evaluate subtraction', () => {
      const expr: any = { '-': [{ var: 'fields.width' }, { var: 'fields.height' }] };
      expect(evaluate(expr, context)).toBe(5);
    });

    it('should evaluate multiplication', () => {
      const expr: any = { '*': [2, 3, 4] };
      expect(evaluate(expr, context)).toBe(24);
    });

    it('should evaluate division', () => {
      const expr: any = { '/': [{ var: 'fields.width' }, 2] };
      expect(evaluate(expr, context)).toBe(5);
    });

    it('should throw an error on division by zero', () => {
      const expr: any = { '/': [10, 0] };
      expect(() => evaluate(expr, context)).toThrow('Division by zero is not allowed.');
    });
  });

  describe('Comparison Operators', () => {
    it('should evaluate == for equal values', () => {
      const expr: any = { '==': [{ var: 'fields.name' }, 'test'] };
      expect(evaluate(expr, context)).toBe(true);
    });

    it('should evaluate == for unequal values', () => {
      const expr: any = { '==': [{ var: 'fields.width' }, 5] };
      expect(evaluate(expr, context)).toBe(false);
    });

    it('should evaluate !=', () => {
      const expr: any = { '!=': [{ var: 'fields.width' }, 5] };
      expect(evaluate(expr, context)).toBe(true);
    });

    it('should evaluate >', () => {
      const expr: any = { '>': [{ var: 'fields.width' }, { var: 'fields.height' }] };
      expect(evaluate(expr, context)).toBe(true);
    });

    it('should evaluate <', () => {
      const expr: any = { '<': [5, 10] };
      expect(evaluate(expr, context)).toBe(true);
    });
  });

  describe('Logical Operators', () => {
    it('should evaluate "and" to true', () => {
      const expr: any = { and: [{ var: 'fields.isPremium' }, { '>': [10, 5] }] };
      expect(evaluate(expr, context)).toBe(true);
    });

    it('should evaluate "and" to false', () => {
      const expr: any = { and: [{ var: 'fields.isPremium' }, { var: 'fields.isBasic' }] };
      expect(evaluate(expr, context)).toBe(false);
    });

    it('should evaluate "or" to true', () => {
      const expr: any = { or: [{ var: 'fields.isPremium' }, { var: 'fields.isBasic' }] };
      expect(evaluate(expr, context)).toBe(true);
    });

    it('should evaluate "or" to false', () => {
        const expr: any = { or: [false, { var: 'fields.isBasic' }] };
        expect(evaluate(expr, context)).toBe(false);
      });

    it('should evaluate "not"', () => {
      const expr: any = { not: [{ var: 'fields.isBasic' }] };
      expect(evaluate(expr, context)).toBe(true);
    });
  });

  describe('Conditional Operator (if)', () => {
    it('should return the "then" branch when condition is true', () => {
      const expr: any = { if: [{ var: 'fields.isPremium' }, 'premium_access', 'basic_access'] };
      expect(evaluate(expr, context)).toBe('premium_access');
    });

    it('should return the "else" branch when condition is false', () => {
      const expr: any = { if: [{ var: 'fields.isBasic' }, 'premium_access', 'basic_access'] };
      expect(evaluate(expr, context)).toBe('basic_access');
    });
  });

  describe('Nested Expressions', () => {
    it('should evaluate complex nested expressions correctly', () => {
      // if ( (width * 2) > 15 && isPremium, "large_premium", "standard")
      const expr: any = {
        if: [
          {
            and: [
              { '>': [{ '*': [{ var: 'fields.width' }, 2] }, 15] },
              { var: 'fields.isPremium' },
            ],
          },
          'large_premium',
          'standard',
        ],
      };
      expect(evaluate(expr, context)).toBe('large_premium');
    });
  });

  describe('Error Handling', () => {
    it('should throw an error for an unsupported operator', () => {
      const expr: any = { unsupported: [1, 2] };
      expect(() => evaluate(expr, context)).toThrow('Unsupported operator: unsupported');
    });
  });
});