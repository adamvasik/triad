const isDebugEnabled = () =>
  typeof process !== 'undefined' && process.env?.TRIAD_CONFIG_DEBUG === 'true';

export const logger = {
  log: (...args: any[]) => {
    if (!isDebugEnabled()) return;
    console.log('[LOG]', ...args);
  },
  error: (...args: any[]) => {
    console.error('[ERROR]', ...args);
  },
  warn: (...args: any[]) => {
    if (!isDebugEnabled()) return;
    console.warn('[WARN]', ...args);
  },
};
