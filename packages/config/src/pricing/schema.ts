import { z } from 'zod';
import { ExpressionSchema } from '../schema';

export const PerMeterPricingRuleSchema = z.object({
  type: z.literal('per_meter'),
  field_id: z.string(),
  rate_cents: z.number().finite(),
  label: z.string().optional(),
});

export const OptionFixedPricingRuleSchema = z.object({
  type: z.literal('option_fixed'),
  field_id: z.string(),
  opt_value: z.any(),
  amount_cents: z.number().finite(),
  label: z.string().optional(),
});

export const FormulaPricingRuleSchema = z.object({
  type: z.literal('formula'),
  expression: z.lazy(() => {
    return ExpressionSchema;
  }),
  rate_cents: z.number().finite().optional(),
  label: z.string().optional(),
  when: z.lazy(() => ExpressionSchema).optional(),
});

export const BomRuleSchema = z.object({
  part_id: z.string(),
  label: z.string(),
  sku: z.string().optional(),
  quantity_expr: z.lazy(() => ExpressionSchema),
  unit: z.string().optional(),
  when: z.lazy(() => ExpressionSchema).optional(),
});

export const PricingRuleSchema = z.discriminatedUnion('type', [
  PerMeterPricingRuleSchema,
  OptionFixedPricingRuleSchema,
  FormulaPricingRuleSchema,
]);

export type PricingRule = z.infer<typeof PricingRuleSchema>;
export type BomRule = z.infer<typeof BomRuleSchema>;

export const PricingRulesSchema = z.object({
  base_price_cents: z.number().finite(),
  currency: z.string().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO 4217 code'),
  sku_template: z.string().optional(),
  rules: z.array(PricingRuleSchema),
  bom_rules: z.array(BomRuleSchema).optional(),
});
