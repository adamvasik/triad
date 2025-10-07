import { z } from 'zod';

// A schema for a basic literal value
const LiteralSchema = z.union([z.string(), z.number(), z.boolean()]);
type Literal = z.infer<typeof LiteralSchema>;

// A schema for a JSON-like object that can contain literals, other objects, or arrays.
// This is defined recursively to allow for nested expressions.
type Expression = Literal | { [key: string]: Expression } | Expression[];
export const ExpressionSchema: z.ZodType<Expression> = z.lazy(() =>
  z.union([LiteralSchema, z.array(z.lazy(() => ExpressionSchema)), z.record(z.lazy(() => ExpressionSchema))])
);


export const ConfigMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string().optional(),
});

export const AssetRefSchema = z.object({
  id: z.string(),
  type: z.enum(['glb', 'texture']),
  url: z.string().url(),
  namedNodes: z.record(z.string()).optional(),
});

const BaseFieldSchema = z.object({
  id: z.string(),
  label: z.string(),
});

export const ScalarFieldSchema = BaseFieldSchema.extend({
  type: z.literal('scalar'),
  default: z.number(),
});

export const EnumFieldSchema = BaseFieldSchema.extend({
  type: z.literal('enum'),
  options: z.array(z.string()),
  default: z.string(),
});

export const BooleanFieldSchema = BaseFieldSchema.extend({
  type: z.literal('boolean'),
  default: z.boolean(),
});

export const ColorFieldSchema = BaseFieldSchema.extend({
  type: z.literal('color'),
  default: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid hex color format"),
});

export const FieldSchema = z.discriminatedUnion('type', [
  ScalarFieldSchema,
  EnumFieldSchema,
  BooleanFieldSchema,
  ColorFieldSchema,
]);

export const SetVisibilityActionSchema = z.object({
  type: z.literal('setVisibility'),
  target: z.array(z.string()),
  value: z.union([z.boolean(), ExpressionSchema]),
});

export const SetColorActionSchema = z.object({
  type: z.literal('setColor'),
  target: z.array(z.string()),
  color: z.union([z.string(), ExpressionSchema]),
});

export const BindingActionSchema = z.discriminatedUnion('type', [
  SetVisibilityActionSchema,
  SetColorActionSchema,
]);

export const BindingSchema = z.object({
  fieldId: z.string(),
  when: ExpressionSchema.optional(),
  actions: z.array(BindingActionSchema),
});

export const ConfigSchema = z.object({
  meta: ConfigMetaSchema,
  assets: z.array(AssetRefSchema),
  fields: z.array(FieldSchema),
  bindings: z.array(BindingSchema),
  pricing: z.any().optional(),
  ui: z.any().optional(),
});