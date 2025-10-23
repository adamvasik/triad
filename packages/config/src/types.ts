import { z } from 'zod';
import {
  ConfigMetaSchema,
  AssetRefSchema,
  FieldSchema,
  BindingSchema,
  BindingActionSchema,
  SetVisibilityActionSchema,
  SetColorActionSchema,
  ConfigSchema,
  ScalarFieldSchema,
  EnumFieldSchema,
  BooleanFieldSchema,
  ColorFieldSchema,
} from './schema';

// Base Types
export type ConfigMeta = z.infer<typeof ConfigMetaSchema>;
export type AssetRef = z.infer<typeof AssetRefSchema>;

// Field Types
export type ScalarField = z.infer<typeof ScalarFieldSchema>;
export type EnumField = z.infer<typeof EnumFieldSchema>;
export type BooleanField = z.infer<typeof BooleanFieldSchema>;
export type ColorField = z.infer<typeof ColorFieldSchema>;
export type Field = z.infer<typeof FieldSchema>;

// Binding & Action Types
import {
  DimensionFieldSchema,
  MoveWithAnchorActionSchema,
  ScaleByDimensionActionSchema,
  TransformActionSchema,
  RepeatModuleActionSchema,
  ReflowLayoutActionSchema,
  StretchGeometryActionSchema
} from "./schema";

export type StretchGeometryAction = z.infer<typeof StretchGeometryActionSchema>;
export type SetVisibilityAction = z.infer<typeof SetVisibilityActionSchema>;
export type SetColorAction = z.infer<typeof SetColorActionSchema>;
export type ScaleByDimensionAction = z.infer<typeof ScaleByDimensionActionSchema>;
export type TransformAction = z.infer<typeof TransformActionSchema>;
export type MoveWithAnchorAction = z.infer<typeof MoveWithAnchorActionSchema>;
export type RepeatModuleAction = z.infer<typeof RepeatModuleActionSchema>;
export type ReflowLayoutAction = z.infer<typeof ReflowLayoutActionSchema>;
export type DimensionField = z.infer<typeof DimensionFieldSchema>;
export type BindingAction = z.infer<typeof BindingActionSchema>;
export type Binding = z.infer<typeof BindingSchema>;

// Expression Type (recursive)
export type Expression = z.infer<typeof BindingSchema>['when'];

// Top-level Config Type
export type Config = z.infer<typeof ConfigSchema>;