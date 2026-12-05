import { z } from 'zod';

// Base Schemas
export type Expression =
  | null
  | string
  | number
  | boolean
  | { var: string | Expression }
  | { '+': Expression[] }
  | { '-': Expression[] }
  | { '*': Expression[] }
  | { '/': Expression[] }
  | { '%': Expression[] }
  | { pow: Expression[] }
  | { '==': Expression[] }
  | { '!=': Expression[] }
  | { '===': Expression[] }
  | { '!==': Expression[] }
  | { '>': Expression[] }
  | { '>=': Expression[] }
  | { '<': Expression[] }
  | { '<=': Expression[] }
  | { and: Expression[] }
  | { or: Expression[] }
  | { not: Expression[] }
  | { if: Expression[] }
  | { min: Expression[] }
  | { max: Expression[] }
  | { round: Expression[] }
  | { clamp: Expression[] }
  | { floor: Expression[] }
  | { ceil: Expression[] }
  | { abs: Expression[] };

const isSafeUrl = (value: string): boolean => {
  const trimmed = value.trim().toLowerCase();
  if (
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('vbscript:') ||
    trimmed.startsWith('data:text/html')
  ) {
    return false;
  }
  return true;
};

const SafeUrlStringSchema = z
  .string()
  .refine(isSafeUrl, 'Unsafe URL protocol is not allowed');

export const ExpressionSchema: z.ZodType<Expression> = z.lazy(() =>
  z.union([
    z.literal(null),
    z.string(),
    z.number(),
    z.boolean(),
    z.object({ var: z.union([z.string(), ExpressionSchema]) }),
    z.object({ '+': z.array(ExpressionSchema) }),
    z.object({ '-': z.array(ExpressionSchema) }),
    z.object({ '*': z.array(ExpressionSchema) }),
    z.object({ '/': z.array(ExpressionSchema) }),
    z.object({ '%': z.array(ExpressionSchema) }),
    z.object({ pow: z.array(ExpressionSchema) }),
    z.object({ '==': z.array(ExpressionSchema) }),
    z.object({ '!=': z.array(ExpressionSchema) }),
    z.object({ '===': z.array(ExpressionSchema) }),
    z.object({ '!==': z.array(ExpressionSchema) }),
    z.object({ '>': z.array(ExpressionSchema) }),
    z.object({ '>=': z.array(ExpressionSchema) }),
    z.object({ '<': z.array(ExpressionSchema) }),
    z.object({ '<=': z.array(ExpressionSchema) }),
    z.object({ and: z.array(ExpressionSchema) }),
    z.object({ or: z.array(ExpressionSchema) }),
    z.object({ not: z.array(ExpressionSchema) }),
    z.object({ if: z.array(ExpressionSchema) }),
    z.object({ min: z.array(ExpressionSchema) }),
    z.object({ max: z.array(ExpressionSchema) }),
    z.object({ round: z.array(ExpressionSchema) }),
    z.object({ clamp: z.array(ExpressionSchema) }),
    z.object({ floor: z.array(ExpressionSchema) }),
    z.object({ ceil: z.array(ExpressionSchema) }),
    z.object({ abs: z.array(ExpressionSchema) }),
  ])
);

export const ThemeSchema = z.object({
  id: z.string(),
  name: z.string(),
  colors: z.record(z.string()), // e.g., { primary: '#ff0000', cta: '#00ff00' }
});

export const StyleSchema = z.object({
  logo: SafeUrlStringSchema.optional(),
  primaryColor: z.string().optional(),
  accentColor: z.string().optional(),
  backgroundColor: z.string().optional(),
  layoutMode: z.enum(['sidebar', 'stepper', 'scroll', 'wizard']).optional(),
  showPrice: z.boolean().optional(),
  allowQuote: z.boolean().optional(),
  allowAddToCart: z.boolean().optional(),
  showShareButton: z.boolean().optional(),
  defaultLocale: z.string().optional(),
  allowedEmbedOrigins: z.array(z.string()).optional(),
  enableAR: z.boolean().optional(),
});

export const ConfigMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  themes: z.record(z.enum(['futuristic', 'professional', 'sleek', 'modern']), ThemeSchema).optional(),
});

export const AssetRefSchema = z.object({
  id: z.string(),
  type: z.string(),
  url: SafeUrlStringSchema,
  usdzUrl: SafeUrlStringSchema.optional(),
  thumbnailUrl: SafeUrlStringSchema.optional(),
  unit: z.string().optional(),
  scaleReference: z
    .object({
      width: z.number().optional(),
      height: z.number().optional(),
      depth: z.number().optional(),
    })
    .optional(),
  namedNodes: z.record(z.string()).optional(),
  anchors: z
    .record(
      z.object({
        node: z.string(),
        pivot: z.tuple([z.number(), z.number(), z.number()]),
      })
    )
    .optional(),
  moduleMetadata: z
    .array(
      z.object({
        id: z.string(),
        length: z.number(),
        authorPivot: z.tuple([z.number(), z.number(), z.number()]),
      })
    )
    .optional(),
  actions: z.array(z.lazy(() => BindingActionSchema)).optional(),
});

// Field Schemas
export const ScalarFieldSchema = z.object({
  id: z.string(),
  type: z.literal('scalar'),
  label: z.string(),
  default: z.number(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  control: z.enum(['slider', 'input', 'input-slider']).optional(),
  section: z.string().optional(),
  stepGroup: z.string().optional(),
  description: z.string().optional(),
  visibilityRule: ExpressionSchema.optional(),
});

export const DimensionFieldSchema = z.object({
  id: z.string(),
  type: z.literal('dimension'),
  label: z.string(),
  default: z.number(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  axes: z.array(z.enum(['x', 'y', 'z'])),
  section: z.string().optional(),
  stepGroup: z.string().optional(),
  description: z.string().optional(),
  visibilityRule: ExpressionSchema.optional(),
});

export const EnumFieldSchema = z.object({
  id: z.string(),
  type: z.literal('enum'),
  label: z.string(),
  options: z.array(z.string()),
  default: z.string(),
  section: z.string().optional(),
  stepGroup: z.string().optional(),
  description: z.string().optional(),
  visibilityRule: ExpressionSchema.optional(),
});

export const BooleanFieldSchema = z.object({
  id: z.string(),
  type: z.literal('boolean'),
  label: z.string(),
  default: z.boolean(),
  section: z.string().optional(),
  stepGroup: z.string().optional(),
  description: z.string().optional(),
  visibilityRule: ExpressionSchema.optional(),
});

export const TextureSettingsSchema = z.object({
  minified: z.boolean().optional(),
  swatchStyle: z.enum(['rect', 'circle']).optional(),
});

export const ColorFieldSchema = z.object({
  id: z.string(),
  type: z.literal('color'),
  label: z.string(),
  default: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid hex color format'),
  control: z.enum(['picker', 'texture']).optional(),
  textureSettings: TextureSettingsSchema.optional(),
  section: z.string().optional(),
  stepGroup: z.string().optional(),
  description: z.string().optional(),
  visibilityRule: ExpressionSchema.optional(),
});

export const FieldSchema = z.discriminatedUnion('type', [
  ScalarFieldSchema,
  DimensionFieldSchema,
  EnumFieldSchema,
  BooleanFieldSchema,
  ColorFieldSchema,
]);

// Action Schemas
export const SetVisibilityActionSchema = z.object({
  type: z.literal('setVisibility'),
  target: z.array(z.string()),
  value: ExpressionSchema,
});

export const SetColorActionSchema = z.object({
  type: z.literal('setColor'),
  target: z.array(z.string()),
  color: ExpressionSchema,
});

export const ScaleByDimensionActionSchema = z.object({
  type: z.literal('scaleByDimension'),
  target: z.array(z.string()),
  baseAssetId: z.string(),
  axes: z.array(z.enum(['x', 'y', 'z'])),
  anchor: z.string().optional(),
});

export const Vec3ExpressionSchema = z.tuple([
  ExpressionSchema,
  ExpressionSchema,
  ExpressionSchema,
]);

export const TransformActionSchema = z.object({
  type: z.literal('transform'),
  target: z.array(z.string()),
  translate: Vec3ExpressionSchema.optional(),
  rotate: Vec3ExpressionSchema.optional(),
  scale: Vec3ExpressionSchema.optional(),
  anchor: z.string().optional(),
});

export const MoveWithAnchorActionSchema = z.object({
  type: z.literal('moveWithAnchor'),
  target: z.array(z.string()),
  fromAnchor: z.string(),
  toAnchor: z.string(),
  offset: Vec3ExpressionSchema.optional(),
});

export const RepeatModuleActionSchema = z.object({
  type: z.literal('repeatModule'),
  prefabId: z.string(),
  targetContainer: z.string(),
  axis: z.enum(['x', 'y', 'z']),
  mode: z.enum(['fixed', 'fit']).optional(),
  moduleLength: ExpressionSchema.optional(),
  spacing: ExpressionSchema.optional(),
  countExpr: ExpressionSchema.optional(),
  availableSpanExpr: ExpressionSchema.optional(),
  offsetExpr: ExpressionSchema.optional(),
  resultKey: z.string().optional(),
});

export const ReflowLayoutActionSchema = z.object({
  type: z.literal('reflowLayout'),
  target: z.array(z.string()),
  layoutMode: z.enum(['linear', 'corners', 'grid']),
  spacing: ExpressionSchema.optional(),
  footprintExpr: z
    .object({
      x: ExpressionSchema,
      y: ExpressionSchema.optional(),
      z: ExpressionSchema,
    })
    .optional(),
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

import { PricingRulesSchema } from './pricing/schema';
// Binding and Config Schemas
export const BindingSchema = z.object({
  fieldId: z.string(),
  when: ExpressionSchema.optional(),
  stages: z
    .array(
      z.object({
        name: z.enum(['pre', 'scale', 'layout', 'finalize']),
        actions: z.array(BindingActionSchema),
      })
    )
    .optional(),
});

export const ConfigSchema = z.object({
  meta: ConfigMetaSchema,
  style: StyleSchema.optional(),
  assets: z.array(AssetRefSchema).optional(),
  fields: z.array(FieldSchema),
  bindings: z.array(BindingSchema),
  pricing: PricingRulesSchema.optional(),
});
