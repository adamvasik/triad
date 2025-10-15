import { Config } from '../types';
import { evaluate } from '../expression/evaluator';
import { PricingRule } from './schema';

interface PriceResult {
  total_cents: number;
  breakdown: { label: string; amount_cents: number }[];
}

export class PricingEngine {
  constructor(private config: Config) {}

  compute(fields: Record<string, any>, derived: Record<string, any>): PriceResult {
    const pricing = this.config.pricing;
    if (!pricing) {
      return { total_cents: 0, breakdown: [] };
    }

    let total_cents = pricing.base_price_cents;
    const breakdown: { label: string; amount_cents: number }[] = [
      { label: 'Base Price', amount_cents: pricing.base_price_cents },
    ];

    for (const rule of pricing.rules) {
      let amount_cents = 0;
      let label = '';

      switch (rule.type) {
        case 'per_meter':
          const fieldValue = fields[rule.field_id];
          if (typeof fieldValue === 'number') {
            amount_cents = fieldValue * rule.rate_cents;
            label = `Per Meter: ${rule.field_id}`;
          }
          break;
        case 'option_fixed':
          if (fields[rule.field_id] === rule.opt_value) {
            amount_cents = rule.amount_cents;
            label = `Option: ${rule.field_id} = ${rule.opt_value}`;
          }
          break;
        case 'formula':
          const value = evaluate(rule.expression, { fields, derived });
          if (typeof value === 'number') {
            amount_cents = rule.rate_cents ? value * rule.rate_cents : value;
            label = rule.label || 'Formula';
          }
          break;
      }

      if (amount_cents !== 0) {
        total_cents += amount_cents;
        breakdown.push({ label, amount_cents });
      }
    }

    return { total_cents, breakdown };
  }
}
