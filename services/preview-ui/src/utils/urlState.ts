import { Config, Field } from '@triad/config';

function toBase64Url(input: string): string {
  const bytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(input)
      : Array.from(unescape(encodeURIComponent(input)), (c) => c.charCodeAt(0));
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  if (typeof TextDecoder !== 'undefined') {
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return decodeURIComponent(escape(binary));
}

function coerceFieldValue(field: Field, raw: unknown): any {
  switch (field.type) {
    case 'scalar':
    case 'dimension': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
      let val = raw;
      if (typeof field.min === 'number') val = Math.max(field.min, val);
      if (typeof field.max === 'number') val = Math.min(field.max, val);
      return val;
    }
    case 'boolean':
      return typeof raw === 'boolean' ? raw : undefined;
    case 'enum':
      return typeof raw === 'string' && field.options.includes(raw) ? raw : undefined;
    case 'color':
      return typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : undefined;
    default:
      return undefined;
  }
}

export function encodeFieldState(
  fields: Record<string, any>,
  config: Config,
): string {
  const diff: Record<string, any> = {};
  for (const field of config.fields || []) {
    const val = fields[field.id];
    if (val !== undefined && val !== field.default) {
      diff[field.id] = val;
    }
  }
  if (Object.keys(diff).length === 0) return '';
  try {
    return toBase64Url(JSON.stringify(diff));
  } catch {
    return '';
  }
}

export function decodeFieldState(
  encoded: string | null | undefined,
  config: Config,
): Record<string, any> {
  if (!encoded || encoded.length > 8192) return {};
  try {
    const parsed = JSON.parse(fromBase64Url(encoded));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, any> = {};
    for (const field of config.fields || []) {
      if (Object.prototype.hasOwnProperty.call(parsed, field.id)) {
        const coerced = coerceFieldValue(field, parsed[field.id]);
        if (coerced !== undefined) {
          result[field.id] = coerced;
        }
      }
    }
    return result;
  } catch {
    return {};
  }
}
