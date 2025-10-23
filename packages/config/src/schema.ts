import { z } from 'zod';
import { PricingRulesSchema } from './pricing/schema';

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

export const ModuleMetaSchema = z.object({
  id: z.string(),
  length: z.number(),
  authorPivot: z.tuple([z.number(), z.number(), z.number()]),
});

export const AssetRefSchema = z.object({
  id: z.string(),
  type: z.enum(['glb', 'texture', 'gltf', 'usdz']),
  url: z.string().url(),
  unit: z.enum(['m', 'cm', 'mm']),
  scaleReference: z.object({
    width: z.number(),
    height: z.number(),
    depth: z.number(),
  }),
  namedNodes: z.record(z.string()).optional(),
  anchors: z.record(z.object({
    node: z.string(),
    pivot: z.tuple([z.number(), z.number(), z.number()]),
  })).optional(),
  moduleMetadata: z.array(ModuleMetaSchema).optional(),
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

export const DimensionFieldSchema = BaseFieldSchema.extend({
    type: z.literal('dimension'),
    axes: z.array(z.enum(['x', 'y', 'z'])),
    unit: z.enum(['m', 'cm']).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    step: z.number().optional(),
    baseAssetId: z.string().optional(),
    default: z.number(),
});

export const FieldSchema = z.discriminatedUnion('type', [
  ScalarFieldSchema,
  EnumFieldSchema,
  BooleanFieldSchema,
  ColorFieldSchema,
  DimensionFieldSchema,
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

export const ScaleByDimensionActionSchema = z.object({
    type: z.literal('scaleByDimension'),
    target: z.array(z.string()),
    baseAssetId: z.string(),
    axes: z.array(z.enum(['x', 'y', 'z'])),
    anchor: z.string().optional(),
});

export const TransformActionSchema = z.object({
    type: z.literal('transform'),
    target: z.array(z.string()),
    translate: ExpressionSchema.optional(),
    rotate: ExpressionSchema.optional(),
    scale: ExpressionSchema.optional(),
    anchor: z.string().optional(),
});

export const MoveWithAnchorActionSchema = z.object({
    type: z.literal('moveWithAnchor'),
    target: z.array(z.string()),
    fromAnchor: z.string(),
    toAnchor: z.string(),
    offset: ExpressionSchema.optional(),
});

export const RepeatModuleActionSchema = z.object({
    type: z.literal('repeatModule'),
    prefabId: z.string(),
    targetContainer: z.string(),
    axis: z.enum(['x', 'y', 'z']),
    mode: z.enum(['fixed', 'fit']).optional(),
    moduleLength: z.number().optional(),
    spacing: z.number().optional(),
    countExpr: ExpressionSchema.optional(),
    offsetExpr: ExpressionSchema.optional(),
    resultKey: z.string().optional(),
});

export const ReflowLayoutActionSchema = z.object({
    type: z.literal('reflowLayout'),
    target: z.array(z.string()),
    layoutMode: z.enum(['linear', 'grid', 'corners']),
    spacing: z.union([z.number(), ExpressionSchema]).optional(),
    footprintExpr: z.object({
        x: ExpressionSchema.optional(),
        y: ExpressionSchema.optional(),
        z: ExpressionSchema.optional(),
    }).optional(),
});

export const StretchGeometryActionSchema = z.object({
  type: z.literal('stretchGeometry'),
  target: z.array(z.string()),
  axis: z.enum(['x', 'y', 'z']),
  scaleExpr: ExpressionSchema,
});

export const BindingActionSchema = z.discriminatedUnion('type', [
  SetVisibilityActionSchema,
  SetColorActionSchema,
  ScaleByDimensionActionSchema,
  TransformActionSchema,
  MoveWithAnchorActionSchema,
  RepeatModuleActionSchema,
  ReflowLayoutActionSchema,
  StretchGeometryActionSchema,
]);

export const BindingStageSchema = z.object({
  name: z.enum(['pre', 'scale', 'layout', 'finalize']),
  actions: z.array(BindingActionSchema),
});

export const BindingSchema = z.object({
  fieldId: z.string(),
  when: ExpressionSchema.optional(),
  stages: z.array(BindingStageSchema),
});

export const ConfigSchema = z.object({
  meta: ConfigMetaSchema,
  assets: z.array(AssetRefSchema),
  fields: z.array(FieldSchema),
  bindings: z.array(BindingSchema),
  pricing: PricingRulesSchema.optional(),
  ui: z.any().optional(),
});