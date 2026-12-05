import { BadRequestException } from '@nestjs/common';
import * as dns from 'node:dns';
import * as net from 'node:net';

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return -1;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inIpv4Cidr(ipInt: number, base: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt < 0 || ipInt < 0) return false;
  const mask = maskBits === 0 ? 0 : (0xffffffff << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

function isPrivateOrSpecialIpv4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt < 0) return true;

  return (
    inIpv4Cidr(ipInt, '0.0.0.0', 8) ||
    inIpv4Cidr(ipInt, '10.0.0.0', 8) ||
    inIpv4Cidr(ipInt, '100.64.0.0', 10) ||
    inIpv4Cidr(ipInt, '127.0.0.0', 8) ||
    inIpv4Cidr(ipInt, '169.254.0.0', 16) ||
    inIpv4Cidr(ipInt, '172.16.0.0', 12) ||
    inIpv4Cidr(ipInt, '192.0.0.0', 24) ||
    inIpv4Cidr(ipInt, '192.0.2.0', 24) ||
    inIpv4Cidr(ipInt, '192.168.0.0', 16) ||
    inIpv4Cidr(ipInt, '198.18.0.0', 15) ||
    inIpv4Cidr(ipInt, '198.51.100.0', 24) ||
    inIpv4Cidr(ipInt, '203.0.113.0', 24) ||
    inIpv4Cidr(ipInt, '224.0.0.0', 4) ||
    inIpv4Cidr(ipInt, '240.0.0.0', 4)
  );
}

function parseHexMappedIpv4(hextets: string[]): string | null {
  // e.g., ::ffff:7f00:1 -> 127.0.0.1
  if (hextets.length < 2) return null;
  const hi = parseInt(hextets[hextets.length - 2], 16);
  const lo = parseInt(hextets[hextets.length - 1], 16);
  if (!Number.isInteger(hi) || !Number.isInteger(lo)) return null;
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isPrivateOrSpecialIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const kind = net.isIP(ip);

  if (kind === 4) {
    return isPrivateOrSpecialIpv4(ip);
  }

  if (kind !== 6) {
    return true;
  }

  if (ip === '::' || ip === '::1') {
    return true;
  }

  // IPv4-mapped IPv6 in dotted form (e.g. ::ffff:127.0.0.1)
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice('::ffff:'.length);
    if (net.isIP(tail) === 4) {
      return isPrivateOrSpecialIpv4(tail);
    }
    const hexParts = tail.split(':').filter(Boolean);
    const mapped = parseHexMappedIpv4(hexParts);
    if (mapped) {
      return isPrivateOrSpecialIpv4(mapped);
    }
  }

  // Expand or inspect leading hextet
  const firstSegment = ip.split(':')[0] || '0';
  const firstHextet = parseInt(firstSegment, 16);
  if (Number.isNaN(firstHextet)) {
    return true;
  }

  // fc00::/7 (Unique Local Addresses: fc00..fdff)
  if ((firstHextet & 0xfe00) === 0xfc00) {
    return true;
  }
  // fe80::/10 (Link-Local)
  if ((firstHextet & 0xffc0) === 0xfe80) {
    return true;
  }
  // ff00::/8 (Multicast)
  if ((firstHextet & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

export type LookupFn = (
  hostname: string,
  options: { all: true },
) => Promise<Array<{ address: string; family: number }>>;

export async function assertSafeWebhookUrl(
  rawUrl: string,
  options?: { allowHttpInDev?: boolean; dnsLookup?: LookupFn },
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new BadRequestException('Invalid webhook URL.');
  }

  const isProd = process.env.NODE_ENV === 'production';
  const allowHttp = Boolean(options?.allowHttpInDev && !isProd);

  if (url.protocol !== 'https:' && !(allowHttp && url.protocol === 'http:')) {
    throw new BadRequestException(
      isProd
        ? 'Webhook URL must use HTTPS.'
        : 'Webhook URL must use HTTPS (or HTTP in non-production).',
    );
  }

  if (url.username || url.password) {
    throw new BadRequestException('Webhook URL must not contain embedded credentials.');
  }

  const hostname = url.hostname.trim().replace(/^\[|\]$/g, '').toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new BadRequestException('Webhook URL targets a restricted internal hostname.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrSpecialIp(hostname)) {
      throw new BadRequestException('Webhook URL targets a private or reserved IP address.');
    }
    return url;
  }

  const lookup: LookupFn =
    options?.dnsLookup ?? ((h, opts) => dns.promises.lookup(h, opts));

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookup(hostname, { all: true });
  } catch {
    throw new BadRequestException('Webhook URL hostname could not be resolved.');
  }

  if (!records || records.length === 0) {
    throw new BadRequestException('Webhook URL hostname resolved to no addresses.');
  }

  for (const record of records) {
    if (isPrivateOrSpecialIp(record.address)) {
      throw new BadRequestException(
        'Webhook URL resolves to a private or restricted IP address.',
      );
    }
  }

  return url;
}
