import { Config } from '../types';
import { evaluate } from '../evaluator';
import { validateFieldValues } from '../validator';
import { BindingEngine, MockScene } from '../engine';

export interface PriceBreakdownItem {
  label: string;
  amount_cents: number;
}

export interface BomItem {
  part_id: string;
  label: string;
  sku?: string;
  quantity: number;
  unit?: string;
}

export interface CommerceSummary {
  sku: string;
  bom: BomItem[];
}

export interface PriceResult {
  total_cents: number;
  breakdown: PriceBreakdownItem[];
}

export interface AuthoritativePriceResult extends PriceResult {
  currency: string;
  derived: Record<string, any>;
  fields: Record<string, any>;
}

export class PricingEngine {
  constructor(private config: Config) {}

  compute(fields: Record<string, any>, derived: Record<string, any> = {}): PriceResult {
    const pricing = this.config.pricing;
    if (!pricing) {
      return { total_cents: 0, breakdown: [] };
    }

    const hiddenFieldIds = new Set<string>();
    for (const field of this.config.fields || []) {
      if (field.visibilityRule !== undefined) {
        const visible = Boolean(evaluate(field.visibilityRule, { fields, derived }));
        if (!visible) {
          hiddenFieldIds.add(field.id);
        }
      }
    }

    const baseCents = Math.round(pricing.base_price_cents);
    if (!Number.isFinite(baseCents)) {
      throw new Error('Invalid base_price_cents in pricing configuration.');
    }
    let total_cents = baseCents;
    const breakdown: PriceBreakdownItem[] = [
      { label: 'Base Price', amount_cents: baseCents },
    ];

    for (const rule of pricing.rules) {
      let amount_cents = 0;
      let label = '';

      switch (rule.type) {
        case 'per_meter': {
          if (hiddenFieldIds.has(rule.field_id)) break;
          const fieldValue = fields[rule.field_id];
          if (typeof fieldValue === 'number' && Number.isFinite(fieldValue)) {
            amount_cents = Math.round(fieldValue * rule.rate_cents);
            label = rule.label || `Per Meter: ${rule.field_id}`;
          }
          break;
        }
        case 'option_fixed': {
          if (hiddenFieldIds.has(rule.field_id)) break;
          if (fields[rule.field_id] === rule.opt_value) {
            amount_cents = Math.round(rule.amount_cents);
            label = rule.label || `Option: ${rule.field_id} = ${rule.opt_value}`;
          }
          break;
        }
        case 'formula': {
          if (
            rule.when !== undefined &&
            !Boolean(evaluate(rule.when, { fields, derived }))
          ) {
            break;
          }
          const value = evaluate(rule.expression, { fields, derived });
          if (typeof value === 'number') {
            if (!Number.isFinite(value)) {
              throw new Error(`Formula pricing rule "${rule.label || 'Formula'}" produced a non-finite number.`);
            }
            const rawAmount =
              rule.rate_cents !== undefined ? value * rule.rate_cents : value;
            if (!Number.isFinite(rawAmount)) {
              throw new Error(`Formula pricing rule "${rule.label || 'Formula'}" overflowed.`);
            }
            amount_cents = Math.round(rawAmount);
            label = rule.label || 'Formula';
          }
          break;
        }
      }

      if (!Number.isFinite(amount_cents)) {
        throw new Error('Pricing rule produced a non-finite amount.');
      }

      if (amount_cents !== 0) {
        total_cents += amount_cents;
        breakdown.push({ label, amount_cents });
      }
    }

    return { total_cents: Math.max(0, Math.round(total_cents)), breakdown };
  }
}

/**
 * Server-authoritative price calculation:
 * 1. Validates and normalizes submitted field values against config.fields.
 * 2. Executes BindingEngine against a headless MockScene to deterministically compute derived values.
 * 3. Evaluates PricingEngine rules using the validated fields and derived values.
 */
export function computeAuthoritativePrice(
  config: Config,
  rawFields: Record<string, unknown> = {},
): AuthoritativePriceResult {
  const validation = validateFieldValues(config, rawFields);
  if (!validation.valid) {
    throw new Error(`Invalid configuration fields: ${validation.errors.join('; ')}`);
  }

  const nodeIds = new Set<string>();
  for (const asset of config.assets || []) {
    if (asset.namedNodes) {
      Object.keys(asset.namedNodes).forEach((k) => nodeIds.add(k));
      Object.values(asset.namedNodes).forEach((v) => nodeIds.add(v));
    }
    if (asset.anchors) {
      Object.values(asset.anchors).forEach((a) => nodeIds.add(a.node));
    }
    if (asset.moduleMetadata) {
      asset.moduleMetadata.forEach((m) => nodeIds.add(m.id));
    }
  }
  for (const binding of config.bindings || []) {
    for (const stage of binding.stages || []) {
      for (const action of stage.actions || []) {
        if ('target' in action && Array.isArray(action.target)) {
          action.target.forEach((t) => nodeIds.add(t));
        }
        if ('prefabId' in action && action.prefabId) {
          nodeIds.add(action.prefabId);
        }
        if ('targetContainer' in action && action.targetContainer) {
          nodeIds.add(action.targetContainer);
        }
      }
    }
  }

  const mockScene = new MockScene(Array.from(nodeIds), config.assets || []);
  const engine = new BindingEngine(config, mockScene);

  for (const [fieldId, value] of Object.entries(validation.values)) {
    engine.fields[fieldId] = value;
  }
  engine.applyAllBindings();

  const priceResult = new PricingEngine(config).compute(validation.values, engine.derived);

  return {
    ...priceResult,
    currency: config.pricing?.currency || 'EUR',
    derived: engine.derived,
    fields: validation.values,
  };
}

function humanizeToken(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function sanitizeSkuSegment(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Converts technical breakdown labels ("Per Meter: width", "Option: roofType = bioclimatic_louvers")
 * into shopper-friendly labels using field definitions in config.fields.
 */
export function formatBreakdownLabel(label: string, config: Config): string {
  const fieldMap = new Map((config.fields || []).map((f) => [f.id, f]));

  if (label.startsWith('Per Meter: ')) {
    const fieldId = label.slice('Per Meter: '.length).trim();
    const field = fieldMap.get(fieldId);
    return field?.label || humanizeToken(fieldId);
  }

  if (label.startsWith('Option: ')) {
    const rest = label.slice('Option: '.length);
    const eqIdx = rest.indexOf(' = ');
    if (eqIdx > 0) {
      const fieldId = rest.slice(0, eqIdx).trim();
      const rawVal = rest.slice(eqIdx + 3).trim();
      const field = fieldMap.get(fieldId);
      const fieldLabel = field?.label || humanizeToken(fieldId);
      if (rawVal === 'true') return `${fieldLabel}: Included`;
      if (rawVal === 'false') return `${fieldLabel}: Excluded`;
      return `${fieldLabel}: ${humanizeToken(rawVal)}`;
    }
  }

  return label;
}

/**
 * Deterministically computes a product SKU and Bill of Materials (BOM)
 * for a given field selection and derived engine state.
 */
export function computeCommerceSummary(
  config: Config,
  fields: Record<string, any>,
  derived: Record<string, any> = {},
): CommerceSummary {
  const template = config.pricing?.sku_template?.trim();
  let sku = '';

  if (template) {
    sku = template
      .replace(/\{([^}]+)\}/g, (_, token: string) => {
        const key = token.trim();
        if (key.startsWith('derived.')) {
          return sanitizeSkuSegment(derived[key.slice('derived.'.length)]);
        }
        return sanitizeSkuSegment(fields[key]);
      })
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  if (!sku) {
    const prefix = sanitizeSkuSegment(config.meta?.id || 'CFG').slice(0, 10) || 'CFG';
    const segments = (config.fields || [])
      .slice(0, 4)
      .map((f) => sanitizeSkuSegment(fields[f.id] ?? f.default))
      .filter(Boolean);
    sku = [prefix, ...segments].join('-');
  }

  const bom: BomItem[] = [];
  for (const rule of config.pricing?.bom_rules || []) {
    if (rule.when !== undefined && !Boolean(evaluate(rule.when, { fields, derived }))) {
      continue;
    }
    const rawQty = evaluate(rule.quantity_expr, { fields, derived });
    if (typeof rawQty === 'number' && Number.isFinite(rawQty)) {
      const quantity = Math.floor(rawQty);
      if (quantity > 0) {
        bom.push({
          part_id: rule.part_id,
          label: rule.label,
          ...(rule.sku ? { sku: rule.sku } : {}),
          quantity,
          ...(rule.unit ? { unit: rule.unit } : {}),
        });
      }
    }
  }

  return { sku, bom };
}
