import { z } from 'zod';
import { AssetRefSchema, FieldSchema, BindingSchema, ConfigSchema } from './schema';

// Base types inferred from Zod schemas
export type AssetRef = z.infer<typeof AssetRefSchema>;
export type Field = z.infer<typeof FieldSchema>;

// Custom discriminated union for Binding for better type inference
type BaseBinding = Omit<z.infer<typeof BindingSchema>, 'actions' | 'stages'>;
interface BindingWithActions extends BaseBinding {
    actions: z.infer<typeof BindingSchema>['actions'];
    stages?: never;
}
interface BindingWithStages extends BaseBinding {
    stages: z.infer<typeof BindingSchema>['stages'];
    actions?: never;
}
export type Binding = BindingWithActions | BindingWithStages;

export type Config = Omit<z.infer<typeof ConfigSchema>, 'bindings'> & {
    bindings: Binding[];
};

// Action types
export type BindingAction = 
    | SetVisibilityAction
    | SetColorAction
    | ScaleByDimensionAction
    | TransformAction
    | MoveWithAnchorAction
    | RepeatModuleAction
    | ReflowLayoutAction
    | StretchGeometryAction;

export interface SetVisibilityAction {
    type: 'setVisibility';
    target: string[];
    value: boolean | { var: string };
}

export interface SetColorAction {
    type: 'setColor';
    target: string[];
    color: string | { var: string };
}

export interface ScaleByDimensionAction {
    type: 'scaleByDimension';
    target: string[];
    baseAssetId: string;
    axes: ('x' | 'y' | 'z')[];
    anchor?: string;
}

export interface TransformAction {
    type: 'transform';
    target: string[];
    translate?: any;
    rotate?: any;
    scale?: any;
    anchor?: string;
}

export interface MoveWithAnchorAction {
    type: 'moveWithAnchor';
    target: string[];
    fromAnchor: string;
    toAnchor: string;
    offset?: any;
}

export interface RepeatModuleAction {
    type: 'repeatModule';
    prefabId: string;
    targetContainer?: string;
    axis: 'x' | 'y' | 'z';
    mode?: 'fit' | 'fixed';
    moduleLength?: any;
    spacing?: any;
    countExpr?: any;
    offsetExpr?: any;
    resultKey?: string;
}

export interface ReflowLayoutAction {
    type: 'reflowLayout';
    target: string[];
    layoutMode: 'linear' | 'grid' | 'corners';
    spacing?: any;
    footprintExpr?: { x: any, z: any };
}

export interface StretchGeometryAction {
    type: 'stretchGeometry';
    target: string[];
    axis: 'x' | 'y' | 'z';
    scaleExpr: any;
}
