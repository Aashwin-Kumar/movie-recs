/**
 * Structured JSON server logger for API & pipeline observability.
 * Always emits valid single-line JSON with timestamp, requestId, stage,
 * statusCode, and errorMessage so Cloudflare Workers Logs / Logpush can
 * index and alert on real failures without silent swallowing.
 */

export interface StructuredErrorLog {
  level: "error" | "warn";
  timestamp: string;
  requestId: string;
  stage: string;
  statusCode: number;
  errorMessage: string;
  meta?: Record<string, unknown>;
}

export function createRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function logStructuredError(params: {
  requestId: string;
  stage: string;
  statusCode: number;
  errorMessage: string;
  level?: "error" | "warn";
  meta?: Record<string, unknown>;
}): StructuredErrorLog {
  const entry: StructuredErrorLog = {
    level: params.level ?? "error",
    timestamp: new Date().toISOString(),
    requestId: params.requestId,
    stage: params.stage,
    statusCode: params.statusCode,
    errorMessage: params.errorMessage,
    ...(params.meta ? { meta: params.meta } : {}),
  };

  const line = JSON.stringify(entry);
  if (entry.level === "warn") {
    console.warn(line);
  } else {
    console.error(line);
  }
  return entry;
}
