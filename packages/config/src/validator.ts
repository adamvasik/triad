import { Config } from './types';

export type FieldValidationResult =
  | { valid: true; values: Record<string, any> }
  | { valid: false; errors: string[] };

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function isStepAligned(value: number, base: number, step: number): boolean {
  if (!Number.isFinite(step) || step <= 0) return true;
  const steps = (value - base) / step;
  return Math.abs(steps - Math.round(steps)) < 1e-6;
}

/**
 * Validates customer-submitted field values against the config's field definitions.
 * Fills in defaults for omitted fields and rejects unknown fields, type mismatches,
 * out-of-range numbers, unaligned steps, invalid enum options, and malformed hex colors.
 */
export function validateFieldValues(
  config: Config,
  rawValues: Record<string, unknown> = {},
): FieldValidationResult {
  if (
    rawValues !== undefined &&
    rawValues !== null &&
    (typeof rawValues !== 'object' || Array.isArray(rawValues))
  ) {
    return { valid: false, errors: ['Field values payload must be a plain object.'] };
  }

  const errors: string[] = [];
  const validated: Record<string, any> = Object.create(null);
  const fieldMap = new Map(config.fields.map((f) => [f.id, f]));

  if (rawValues && typeof rawValues === 'object') {
    for (const key of Object.keys(rawValues)) {
      if (!fieldMap.has(key)) {
        errors.push(`Unknown field: "${key}"`);
      }
    }
  }

  for (const field of config.fields) {
    const hasValue =
      rawValues !== null &&
      rawValues !== undefined &&
      Object.prototype.hasOwnProperty.call(rawValues, field.id) &&
      rawValues[field.id] !== undefined;

    const val = hasValue ? rawValues[field.id] : field.default;

    switch (field.type) {
      case 'scalar':
      case 'dimension': {
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          errors.push(`Field "${field.id}" must be a finite number.`);
          break;
        }
        if (field.min !== undefined && val < field.min) {
          errors.push(`Field "${field.id}" (${val}) is below minimum (${field.min}).`);
        }
        if (field.max !== undefined && val > field.max) {
          errors.push(`Field "${field.id}" (${val}) exceeds maximum (${field.max}).`);
        }
        if (
          hasValue &&
          field.step !== undefined &&
          field.step > 0 &&
          !isStepAligned(val, field.min ?? 0, field.step)
        ) {
          errors.push(
            `Field "${field.id}" (${val}) is not aligned to step ${field.step}.`,
          );
        }
        validated[field.id] = val;
        break;
      }
      case 'enum': {
        if (typeof val !== 'string' || !field.options.includes(val)) {
          errors.push(
            `Field "${field.id}" value "${String(val)}" must be one of: ${field.options.join(', ')}.`,
          );
          break;
        }
        validated[field.id] = val;
        break;
      }
      case 'boolean': {
        if (typeof val !== 'boolean') {
          errors.push(`Field "${field.id}" must be a boolean.`);
          break;
        }
        validated[field.id] = val;
        break;
      }
      case 'color': {
        if (typeof val !== 'string' || !HEX_COLOR_RE.test(val)) {
          errors.push(`Field "${field.id}" must be a 6-digit hex color (e.g. #4B4B4B).`);
          break;
        }
        validated[field.id] = val;
        break;
      }
      default: {
        errors.push(`Unsupported field type for "${(field as any).id}".`);
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, values: Object.assign({}, validated) };
}
