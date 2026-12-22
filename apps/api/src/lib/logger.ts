export type LogLevel = "info" | "warn" | "error";

export interface StructuredLogEntry {
  ts: string;
  level: LogLevel;
  event: string;
  [key: string]: unknown;
}

function shouldEmit(level: LogLevel): boolean {
  if (process.env.NODE_ENV === "test" && level !== "error") {
    return false;
  }
  return true;
}

function emit(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  if (!shouldEmit(level)) return;
  const entry: StructuredLogEntry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (event: string, fields?: Record<string, unknown>) => emit("info", event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit("warn", event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields),
};
