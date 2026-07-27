// ─── In-Memory Log Buffer ────────────────────────────────────────────────
// Captures console.log/error/warn output into a ring buffer for the
// /api/logs endpoint. Drop-in: call install() once on startup.

const MAX_ENTRIES = 500;

export interface LogEntry {
  level: 'log' | 'warn' | 'error';
  msg: string;
  ts: string; // ISO
}

const buffer: LogEntry[] = [];

/** Add an entry to the ring buffer */
function push(level: LogEntry['level'], msg: string): void {
  buffer.push({ level, msg, ts: new Date().toISOString() });
  if (buffer.length > MAX_ENTRIES) {
    buffer.splice(0, buffer.length - MAX_ENTRIES);
  }
}

/** Return a copy of all buffered entries (newest last) */
export function getLogs(): LogEntry[] {
  return [...buffer];
}

/** Return the N most recent entries (newest first) */
export function getRecentLogs(n: number): LogEntry[] {
  return buffer.slice(-n).reverse();
}

/** Clear the log buffer */
export function clearLogs(): void {
  buffer.length = 0;
}

/** Override console methods to capture output */
export function install(): void {
  const origLog = console.log.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  console.log = (...args: unknown[]) => {
    push('log', args.map(String).join(' '));
    origLog(...args);
  };

  console.warn = (...args: unknown[]) => {
    push('warn', args.map(String).join(' '));
    origWarn(...args);
  };

  console.error = (...args: unknown[]) => {
    push('error', args.map(String).join(' '));
    origError(...args);
  };
}
