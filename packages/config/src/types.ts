import { z } from 'zod';
import {
  ConfigMetaSchema,
  StyleSchema,
  AssetRefSchema,
  FieldSchema,
  BindingSchema,
  ConfigSchema,
  BindingActionSchema,
  ScaleByDimensionActionSchema,
  TransformActionSchema,
  MoveWithAnchorActionSchema,
  RepeatModuleActionSchema,
  ReflowLayoutActionSchema,
  StretchGeometryActionSchema,
  SetColorActionSchema,
  SetVisibilityActionSchema,
  ExpressionSchema,
  ScalarFieldSchema,
  DimensionFieldSchema,
  EnumFieldSchema,
  BooleanFieldSchema,
  ColorFieldSchema,
} from './schema';
import { PricingRulesSchema, PricingRuleSchema } from './pricing/schema';

// Base Types
export type Expression = z.infer<typeof ExpressionSchema>;
export type ConfigMeta = z.infer<typeof ConfigMetaSchema>;
export type ConfigStyle = z.infer<typeof StyleSchema>;
export type AssetRef = z.infer<typeof AssetRefSchema>;
export type PricingRules = z.infer<typeof PricingRulesSchema>;
export type PricingRule = z.infer<typeof PricingRuleSchema>;
export type Field = z.infer<typeof FieldSchema>;
export type ScalarField = z.infer<typeof ScalarFieldSchema>;
export type DimensionField = z.infer<typeof DimensionFieldSchema>;
export type EnumField = z.infer<typeof EnumFieldSchema>;
export type BooleanField = z.infer<typeof BooleanFieldSchema>;
export type ColorField = z.infer<typeof ColorFieldSchema>;
export type Binding = z.infer<typeof BindingSchema>;
export type Config = z.infer<typeof ConfigSchema>;

// Action Types
export type BindingAction = z.infer<typeof BindingActionSchema>;
export type ScaleByDimensionAction = z.infer<
  typeof ScaleByDimensionActionSchema
>;
export type TransformAction = z.infer<typeof TransformActionSchema>;
export type MoveWithAnchorAction = z.infer<typeof MoveWithAnchorActionSchema>;
export type RepeatModuleAction = z.infer<typeof RepeatModuleActionSchema>;
export type ReflowLayoutAction = z.infer<typeof ReflowLayoutActionSchema>;
export type StretchGeometryAction = z.infer<typeof StretchGeometryActionSchema>;
export type SetColorAction = z.infer<typeof SetColorActionSchema>;
export type SetVisibilityAction = z.infer<typeof SetVisibilityActionSchema>;

// Vector Type
export type Vec3 = [number, number, number];
