import { z } from 'zod';
import { ExpressionSchema } from '../schema';

export const PerMeterPricingRuleSchema = z.object({
  type: z.literal('per_meter'),
  field_id: z.string(),
  rate_cents: z.number(),
});

export const OptionFixedPricingRuleSchema = z.object({
  type: z.literal('option_fixed'),
  field_id: z.string(),
  opt_value: z.any(),
  amount_cents: z.number(),
});

export const FormulaPricingRuleSchema = z.object({
  type: z.literal('formula'),
  expression: z.lazy(() => {
    return ExpressionSchema;
  }),
  rate_cents: z.number().optional(),
  label: z.string().optional(),
});

export const PricingRuleSchema = z.discriminatedUnion('type', [
    PerMeterPricingRuleSchema,
    OptionFixedPricingRuleSchema,
    FormulaPricingRuleSchema,
]);

export type PricingRule = z.infer<typeof PricingRuleSchema>;

export const PricingRulesSchema = z.object({
  base_price_cents: z.number(),
  currency: z.string(),
  rules: z.array(PricingRuleSchema),
});
