const DEBUG = false;

export const logger = {
  log: (...args: any[]) => {
    if (!DEBUG) return;
    console.log('[LOG]', ...args);
  },
  error: (...args: any[]) => {
    if (!DEBUG) return;
    console.error('[ERROR]', ...args);
  },
  warn: (...args: any[]) => {
    if (!DEBUG) return;
    console.warn('[WARN]', ...args);
  },
};
