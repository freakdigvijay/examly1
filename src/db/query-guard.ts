import { AsyncLocalStorage } from "node:async_hooks";
import type { AnyD1Database } from "drizzle-orm/d1";

export const MAX_D1_QUERY_ROWS = 100_000;
export const SOFT_WARN_D1_QUERY_ROWS = 25_000;

export type D1GuardFailureReason =
  | "PREFLIGHT_BLOCKED"
  | "QUOTA_EXCEEDED"
  | "BATCH_EXCEEDED"
  | "REQUEST_BUDGET_EXCEEDED"
  | "CIRCUIT_OPEN";

export interface D1GuardAlert {
  timestamp: string;
  reason: D1GuardFailureReason;
  culprit: string;
  rowsRead: number;
  rowsWritten: number;
  limit: number;
  sqlPreview: string;
  detail: string;
  stackFrames: string[];
}

interface RequestRowBudget {
  totalRowsRead: number;
  totalRowsWritten: number;
  limit: number;
  topCulprit: { culprit: string; rows: number; sqlPreview: string } | null;
}

interface RawD1Meta {
  rows_read?: number;
  rows_written?: number;
  duration?: number;
}

interface RawD1Result {
  results?: unknown[];
  success?: boolean;
  meta?: RawD1Meta;
}

interface RawD1PreparedStatement {
  bind(...values: unknown[]): RawD1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  run(): Promise<RawD1Result>;
  all<T = unknown>(): Promise<RawD1Result & { results: T[] }>;
  raw<T = unknown>(options?: { columnNames?: boolean }): Promise<T[]>;
}

const RAW_STMT = Symbol("rawD1PreparedStatement");
const STMT_META = Symbol("d1GuardStmtMeta");
const GUARDED_BINDING = Symbol("d1GuardedBinding");
const GUARDED_DRIZZLE = Symbol("d1GuardedDrizzle");

const requestBudgetStorage = new AsyncLocalStorage<RequestRowBudget>();
const callerContextStorage = new AsyncLocalStorage<{ culprit: string; stackFrames: string[] }>();
const blockedSqlSignatures = new Map<string, { culprit: string; reason: D1GuardFailureReason; detail: string }>();
const explainPlanCache = new Map<string, { correlatedSubquery: boolean; fullScanTable: string | null; details: string[] }>();
const recentAlerts: D1GuardAlert[] = [];

const MAX_RECENT_ALERTS = 30;
const MAX_EXPLAIN_CACHE = 400;
const OPERATIONAL_TABLES = new Set([
  "questions",
  "exam_questions",
  "test_attempts",
  "users",
  "sessions",
  "ai_usage_logs",
  "payment_orders",
  "support_messages",
]);

export class D1RowLimitExceededError extends Error {
  readonly reason: D1GuardFailureReason;
  readonly rowsRead: number;
  readonly rowsWritten: number;
  readonly limit: number;
  readonly culprit: string;
  readonly sqlPreview: string;
  readonly stackFrames: string[];
  readonly userWarning: string;

  constructor(params: {
    reason: D1GuardFailureReason;
    rowsRead: number;
    rowsWritten: number;
    limit?: number;
    culprit: string;
    sqlPreview: string;
    detail: string;
    stackFrames: string[];
  }) {
    const limit = params.limit ?? MAX_D1_QUERY_ROWS;
    const userWarning =
      `D1 Safety Guard stopped a heavy SQL query (limit: ${limit.toLocaleString()} rows, ` +
      `read: ${params.rowsRead.toLocaleString()}, written: ${params.rowsWritten.toLocaleString()}). ` +
      `Culprit: ${params.culprit}. ${params.detail}`;
    super(userWarning);
    this.name = "D1RowLimitExceededError";
    this.reason = params.reason;
    this.rowsRead = params.rowsRead;
    this.rowsWritten = params.rowsWritten;
    this.limit = limit;
    this.culprit = params.culprit;
    this.sqlPreview = params.sqlPreview;
    this.stackFrames = params.stackFrames;
    this.userWarning = userWarning;
  }
}

export function getRecentD1GuardAlerts(): D1GuardAlert[] {
  return [...recentAlerts];
}

export function clearBlockedD1Signatures(): void {
  blockedSqlSignatures.clear();
}

export function unwrapD1RowLimitError(err: unknown): D1RowLimitExceededError | null {
  let curr: unknown = err;
  for (let depth = 0; depth < 5 && curr && typeof curr === "object"; depth++) {
    if (curr instanceof D1RowLimitExceededError) return curr;
    curr = (curr as { cause?: unknown }).cause;
  }
  return null;
}

export async function runWithD1RowBudget<T>(
  fn: () => Promise<T>,
  limit = MAX_D1_QUERY_ROWS
): Promise<T> {
  return requestBudgetStorage.run(
    {
      totalRowsRead: 0,
      totalRowsWritten: 0,
      limit,
      topCulprit: null,
    },
    fn
  );
}

export function captureCallerCulprit(fallbackCulprit?: string, fallbackFrames?: string[]): {
  culprit: string;
  stackFrames: string[];
} {
  const stack = new Error().stack ?? "";
  const lines = stack
    .split("\n")
    .slice(1)
    .map((line) => line.trim())
    .filter(Boolean);

  const appFrames: string[] = [];
  for (const line of lines) {
    if (
      line.includes("query-guard") ||
      line.includes("src/db/index") ||
      line.includes("node_modules") ||
      line.includes("node:internal") ||
      line.includes("node:async_hooks")
    ) {
      continue;
    }
    const cleaned = line.replace(/^at\s+/, "").replace(/^file:\/\//, "");
    appFrames.push(cleaned);
    if (appFrames.length >= 6) break;
  }

  if (appFrames.length > 0) {
    return {
      culprit: appFrames[0],
      stackFrames: appFrames,
    };
  }

  const storedCaller = callerContextStorage.getStore();
  if (storedCaller?.culprit) {
    return storedCaller;
  }

  if (fallbackCulprit && fallbackCulprit !== "unknown" && !fallbackCulprit.includes("node_modules")) {
    return {
      culprit: fallbackCulprit,
      stackFrames: fallbackFrames ?? [fallbackCulprit],
    };
  }

  const firstNonGuard = lines.find((l) => !l.includes("query-guard") && !l.includes("src/db/index"));
  return {
    culprit: firstNonGuard ? firstNonGuard.replace(/^at\s+/, "") : "unknown-caller",
    stackFrames: lines.slice(0, 5),
  };
}

function wrapQueryBuilderWithCaller<T extends object>(
  builder: T,
  caller: { culprit: string; stackFrames: string[] }
): T {
  return new Proxy(builder, {
    get(target, prop, receiver) {
      if (prop === "then") {
        const origThen = Reflect.get(target, "then", target);
        if (typeof origThen === "function") {
          return (onFulfilled?: unknown, onRejected?: unknown) =>
            callerContextStorage.run(caller, () =>
              (origThen as (a?: unknown, b?: unknown) => unknown).call(target, onFulfilled, onRejected)
            );
        }
      }
      const value = Reflect.get(target, prop, receiver);
      if (typeof value === "function") {
        return (...args: unknown[]) => {
          const next = (value as (...a: unknown[]) => unknown).apply(target, args);
          if (next && (typeof next === "object" || typeof next === "function")) {
            return wrapQueryBuilderWithCaller(next as object, caller);
          }
          return next;
        };
      }
      return value;
    },
  });
}

export function wrapDrizzleWithCallerTracking<T extends object>(drizzleDb: T): T {
  const rec = drizzleDb as Record<string | symbol, unknown>;
  if (!drizzleDb || rec[GUARDED_DRIZZLE]) return drizzleDb;

  const entryMethods = new Set(["select", "selectDistinct", "insert", "update", "delete", "run", "all", "get", "values", "batch"]);
  return new Proxy(drizzleDb, {
    get(target, prop, receiver) {
      if (prop === GUARDED_DRIZZLE) return true;
      const value = Reflect.get(target, prop, receiver);
      if (typeof value === "function" && typeof prop === "string" && entryMethods.has(prop)) {
        return (...args: unknown[]) => {
          const caller = captureCallerCulprit();
          const res = callerContextStorage.run(caller, () => (value as (...a: unknown[]) => unknown).apply(target, args));
          if (res && typeof res === "object") {
            return wrapQueryBuilderWithCaller(res, caller);
          }
          return res;
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

export function sanitizeSqlPreview(sqlText: string, maxLen = 280): string {
  const collapsed = String(sqlText || "").replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxLen) return collapsed;
  return `${collapsed.slice(0, maxLen)}...`;
}

export function normalizeSqlSignature(sqlText: string): string {
  return String(sqlText || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\(\s*\?(?:\s*,\s*\?)*\s*\)/g, "(?*)")
    .slice(0, 600);
}

function recordAlert(alert: D1GuardAlert): void {
  recentAlerts.unshift(alert);
  if (recentAlerts.length > MAX_RECENT_ALERTS) {
    recentAlerts.length = MAX_RECENT_ALERTS;
  }
}

function logHighlightedBlock(alert: D1GuardAlert): void {
  console.error(
    [
      "",
      "========================================================================",
      `[D1-SAFETY-GUARD][STOPPED] Exceeded ${alert.limit.toLocaleString()} row safety limit (${alert.reason})`,
      `Culprit   : ${alert.culprit}`,
      `Rows Read : ${alert.rowsRead.toLocaleString()} | Rows Written: ${alert.rowsWritten.toLocaleString()}`,
      `Detail    : ${alert.detail}`,
      `SQL       : ${alert.sqlPreview}`,
      ...(alert.stackFrames.length ? [`Trace     : ${alert.stackFrames.join(" <- ")}`] : []),
      "========================================================================",
      "",
    ].join("\n")
  );
}

function logSoftWarning(params: {
  label: string;
  culprit: string;
  rowsRead: number;
  rowsWritten: number;
  sqlPreview: string;
  detail: string;
}): void {
  console.warn(
    `[D1-SAFETY-GUARD][${params.label}] Culprit=${params.culprit} | read=${params.rowsRead.toLocaleString()} | written=${params.rowsWritten.toLocaleString()} | ${params.detail} | SQL=${params.sqlPreview}`
  );
}

function tripAndThrow(params: {
  reason: D1GuardFailureReason;
  sqlSignature: string;
  sqlPreview: string;
  culprit: string;
  stackFrames: string[];
  rowsRead: number;
  rowsWritten: number;
  limit?: number;
  detail: string;
  tripCircuit?: boolean;
}): never {
  const limit = params.limit ?? MAX_D1_QUERY_ROWS;
  if (params.tripCircuit !== false && params.sqlSignature) {
    blockedSqlSignatures.set(params.sqlSignature, {
      culprit: params.culprit,
      reason: params.reason,
      detail: params.detail,
    });
  }

  const alert: D1GuardAlert = {
    timestamp: new Date().toISOString(),
    reason: params.reason,
    culprit: params.culprit,
    rowsRead: params.rowsRead,
    rowsWritten: params.rowsWritten,
    limit,
    sqlPreview: params.sqlPreview,
    detail: params.detail,
    stackFrames: params.stackFrames,
  };
  recordAlert(alert);
  logHighlightedBlock(alert);

  throw new D1RowLimitExceededError({
    reason: params.reason,
    rowsRead: params.rowsRead,
    rowsWritten: params.rowsWritten,
    limit,
    culprit: params.culprit,
    sqlPreview: params.sqlPreview,
    detail: params.detail,
    stackFrames: params.stackFrames,
  });
}

function isDdlOrMetaQuery(sqlText: string): boolean {
  return /^\s*(create|alter|drop|pragma|explain|begin|commit|rollback|savepoint|release|vacuum|analyze)\b/i.test(
    sqlText
  );
}

function extractNumericLimit(sqlText: string): number | null {
  const match = /\blimit\s+(\d+)\b/i.exec(sqlText);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

function extractNumericOffset(sqlText: string): number | null {
  const match = /\boffset\s+(\d+)\b/i.exec(sqlText);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

async function inspectQueryPlanOnce(
  rawBinding: AnyD1Database,
  sqlText: string,
  sqlSignature: string,
  boundParams: unknown[]
): Promise<{ correlatedSubquery: boolean; fullScanTable: string | null; details: string[] } | null> {
  const cached = explainPlanCache.get(sqlSignature);
  if (cached) return cached;

  const trimmed = sqlText.trim();
  if (!/^(select|with|update|delete)\b/i.test(trimmed)) return null;
  if (trimmed === "SELECT 1" || /^select\s+1\s*;?$/i.test(trimmed)) return null;

  try {
    const rawPrep = (rawBinding as unknown as { prepare: (q: string) => RawD1PreparedStatement }).prepare(
      `EXPLAIN QUERY PLAN ${trimmed}`
    );
    const explainStmt = boundParams.length > 0 ? rawPrep.bind(...boundParams) : rawPrep;
    const res = await explainStmt.all<{ detail?: string }>();
    const explainRows = (res?.results ?? []) as Array<{ detail?: string }>;
    const details = explainRows.map((r) => String(r?.detail ?? "")).filter(Boolean);

    const correlatedSubquery = details.some((d) => /CORRELATED\s+(SCALAR|LIST)\s+SUBQUERY/i.test(d));
    let fullScanTable: string | null = null;
    for (const d of details) {
      const scanMatch = /^SCAN\s+([a-zA-Z0-9_]+)(?:\s|$)/i.exec(d);
      if (scanMatch && !/USING\s+(?:COVERING\s+)?INDEX/i.test(d)) {
        const tbl = scanMatch[1];
        if (OPERATIONAL_TABLES.has(tbl.toLowerCase())) {
          fullScanTable = tbl;
          break;
        }
      }
    }

    const verdict = { correlatedSubquery, fullScanTable, details };
    if (explainPlanCache.size >= MAX_EXPLAIN_CACHE) {
      const oldestKey = explainPlanCache.keys().next().value;
      if (oldestKey) explainPlanCache.delete(oldestKey);
    }
    explainPlanCache.set(sqlSignature, verdict);
    return verdict;
  } catch {
    return null;
  }
}

async function runPreflightGuard(params: {
  rawBinding: AnyD1Database;
  sqlText: string;
  boundParams: unknown[];
  culprit: string;
  stackFrames: string[];
}): Promise<void> {
  const { rawBinding, sqlText, boundParams, culprit, stackFrames } = params;
  const sqlPreview = sanitizeSqlPreview(sqlText);
  const sqlSignature = normalizeSqlSignature(sqlText);

  const openCircuit = blockedSqlSignatures.get(sqlSignature);
  if (openCircuit) {
    tripAndThrow({
      reason: "CIRCUIT_OPEN",
      sqlSignature,
      sqlPreview,
      culprit,
      stackFrames,
      rowsRead: 0,
      rowsWritten: 0,
      detail: `Blocked by circuit breaker (previously flagged at ${openCircuit.culprit}: ${openCircuit.detail}).`,
      tripCircuit: false,
    });
  }

  if (isDdlOrMetaQuery(sqlText)) return;

  const budget = requestBudgetStorage.getStore();
  if (budget && budget.totalRowsRead > budget.limit) {
    const culpritLabel = budget.topCulprit ? `${culprit} (heaviest earlier: ${budget.topCulprit.culprit})` : culprit;
    tripAndThrow({
      reason: "REQUEST_BUDGET_EXCEEDED",
      sqlSignature,
      sqlPreview,
      culprit: culpritLabel,
      stackFrames,
      rowsRead: budget.totalRowsRead,
      rowsWritten: budget.totalRowsWritten,
      limit: budget.limit,
      detail: `Cumulative request D1 rows read (${budget.totalRowsRead.toLocaleString()}) exceeded ${budget.limit.toLocaleString()}.`,
      tripCircuit: false,
    });
  }

  const limitVal = extractNumericLimit(sqlText);
  if (limitVal !== null && limitVal > MAX_D1_QUERY_ROWS) {
    tripAndThrow({
      reason: "PREFLIGHT_BLOCKED",
      sqlSignature,
      sqlPreview,
      culprit,
      stackFrames,
      rowsRead: 0,
      rowsWritten: 0,
      detail: `SQL LIMIT ${limitVal.toLocaleString()} exceeds max safe row limit (${MAX_D1_QUERY_ROWS.toLocaleString()}).`,
    });
  }

  const offsetVal = extractNumericOffset(sqlText);
  if (offsetVal !== null && offsetVal > MAX_D1_QUERY_ROWS) {
    tripAndThrow({
      reason: "PREFLIGHT_BLOCKED",
      sqlSignature,
      sqlPreview,
      culprit,
      stackFrames,
      rowsRead: 0,
      rowsWritten: 0,
      detail: `SQL OFFSET ${offsetVal.toLocaleString()} exceeds max safe row scan limit (${MAX_D1_QUERY_ROWS.toLocaleString()}).`,
    });
  }

  const plan = await inspectQueryPlanOnce(rawBinding, sqlText, sqlSignature, boundParams);
  if (plan?.correlatedSubquery) {
    tripAndThrow({
      reason: "PREFLIGHT_BLOCKED",
      sqlSignature,
      sqlPreview,
      culprit,
      stackFrames,
      rowsRead: 0,
      rowsWritten: 0,
      detail: `Detected O(N^2) correlated subquery in query plan [${plan.details.join(" | ")}]. Stopped before execution.`,
    });
  }

  if (plan?.fullScanTable && limitVal === null && !/\b(group\s+by|count\(|max\(|min\(|sum\()\b/i.test(sqlText)) {
    logSoftWarning({
      label: "SCAN-WARNING",
      culprit,
      rowsRead: 0,
      rowsWritten: 0,
      sqlPreview,
      detail: `Unindexed full table SCAN on "${plan.fullScanTable}" without LIMIT (plan: ${plan.details.join(" | ")})`,
    });
  }
}

function checkPostExecutionMeta(params: {
  meta?: RawD1Meta;
  sqlText: string;
  culprit: string;
  stackFrames: string[];
  rowCountHint?: number;
}): void {
  const rowsRead = Number(params.meta?.rows_read ?? params.rowCountHint ?? 0);
  const rowsWritten = Number(params.meta?.rows_written ?? 0);
  const sqlPreview = sanitizeSqlPreview(params.sqlText);
  const sqlSignature = normalizeSqlSignature(params.sqlText);

  const budget = requestBudgetStorage.getStore();
  if (budget) {
    budget.totalRowsRead += Number(params.meta?.rows_read ?? 0);
    budget.totalRowsWritten += rowsWritten;
    const currentRows = Number(params.meta?.rows_read ?? 0) + rowsWritten;
    if (!budget.topCulprit || currentRows > budget.topCulprit.rows) {
      budget.topCulprit = { culprit: params.culprit, rows: currentRows, sqlPreview };
    }
  }

  if (rowsRead > MAX_D1_QUERY_ROWS || rowsWritten > MAX_D1_QUERY_ROWS) {
    tripAndThrow({
      reason: "QUOTA_EXCEEDED",
      sqlSignature,
      sqlPreview,
      culprit: params.culprit,
      stackFrames: params.stackFrames,
      rowsRead,
      rowsWritten,
      detail: `Single D1 query touched ${Math.max(rowsRead, rowsWritten).toLocaleString()} rows (limit ${MAX_D1_QUERY_ROWS.toLocaleString()}).`,
    });
  }

  if (budget && (budget.totalRowsRead > budget.limit || budget.totalRowsWritten > budget.limit)) {
    const heaviest = budget.topCulprit ? ` Heaviest query: ${budget.topCulprit.culprit} (${budget.topCulprit.rows.toLocaleString()} rows).` : "";
    tripAndThrow({
      reason: "REQUEST_BUDGET_EXCEEDED",
      sqlSignature,
      sqlPreview,
      culprit: params.culprit,
      stackFrames: params.stackFrames,
      rowsRead: budget.totalRowsRead,
      rowsWritten: budget.totalRowsWritten,
      limit: budget.limit,
      detail: `Cumulative D1 rows in this request reached ${budget.totalRowsRead.toLocaleString()} read / ${budget.totalRowsWritten.toLocaleString()} written.${heaviest}`,
      tripCircuit: false,
    });
  }

  if (rowsRead >= SOFT_WARN_D1_QUERY_ROWS || rowsWritten >= SOFT_WARN_D1_QUERY_ROWS) {
    logSoftWarning({
      label: "HIGH-READ-WARNING",
      culprit: params.culprit,
      rowsRead,
      rowsWritten,
      sqlPreview,
      detail: `High D1 row usage approaching ${MAX_D1_QUERY_ROWS.toLocaleString()} limit`,
    });
  }
}

export function recordAndCheckMemoryScan(params: {
  rowsScanned: number;
  rowsWritten?: number;
  sqlPreview: string;
}): void {
  const rowsRead = Math.max(0, Math.round(params.rowsScanned));
  const rowsWritten = Math.max(0, Math.round(params.rowsWritten ?? 0));
  const { culprit, stackFrames } = captureCallerCulprit();

  if (rowsRead > MAX_D1_QUERY_ROWS || rowsWritten > MAX_D1_QUERY_ROWS) {
    tripAndThrow({
      reason: "QUOTA_EXCEEDED",
      sqlSignature: normalizeSqlSignature(params.sqlPreview),
      sqlPreview: sanitizeSqlPreview(params.sqlPreview),
      culprit,
      stackFrames,
      rowsRead,
      rowsWritten,
      detail: `In-memory fallback query scanned ${rowsRead.toLocaleString()} rows (limit ${MAX_D1_QUERY_ROWS.toLocaleString()}).`,
      tripCircuit: false,
    });
  }

  if (rowsRead >= SOFT_WARN_D1_QUERY_ROWS) {
    logSoftWarning({
      label: "HIGH-READ-WARNING",
      culprit,
      rowsRead,
      rowsWritten,
      sqlPreview: sanitizeSqlPreview(params.sqlPreview),
      detail: `In-memory query approaching ${MAX_D1_QUERY_ROWS.toLocaleString()} row limit`,
    });
  }
}

function countTopLevelSelectColumns(sqlText: string): number | null {
  const selectMatch = /\bselect\b([\s\S]*?)\bfrom\b/i.exec(sqlText);
  if (!selectMatch) return null;
  const body = selectMatch[1].trim();
  if (!body || body.includes("*")) return null;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let count = 1;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === "(") depth++;
      else if (ch === ")" && depth > 0) depth--;
      else if (ch === "," && depth === 0) count++;
    }
  }
  return count;
}

interface TrackedStmtMeta {
  sqlText: string;
  boundParams: unknown[];
  prepCulprit: string;
  prepFrames: string[];
}

function wrapPreparedStatement(
  rawBinding: AnyD1Database,
  rawStmt: RawD1PreparedStatement,
  meta: TrackedStmtMeta
): RawD1PreparedStatement {
  const wrapped: RawD1PreparedStatement & { [RAW_STMT]: RawD1PreparedStatement; [STMT_META]: TrackedStmtMeta } = {
    [RAW_STMT]: rawStmt,
    [STMT_META]: meta,
    bind(...values: unknown[]) {
      const { culprit, stackFrames } = captureCallerCulprit(meta.prepCulprit, meta.prepFrames);
      const nextRaw = rawStmt.bind(...values);
      return wrapPreparedStatement(rawBinding, nextRaw, {
        sqlText: meta.sqlText,
        boundParams: values,
        prepCulprit: culprit,
        prepFrames: stackFrames,
      });
    },
    async first<T = unknown>(colName?: string): Promise<T | null> {
      const { culprit, stackFrames } = captureCallerCulprit(meta.prepCulprit, meta.prepFrames);
      await runPreflightGuard({
        rawBinding,
        sqlText: meta.sqlText,
        boundParams: meta.boundParams,
        culprit,
        stackFrames,
      });

      const res = colName !== undefined ? await rawStmt.first<T>(colName) : await rawStmt.first<T>();
      checkPostExecutionMeta({
        sqlText: meta.sqlText,
        culprit,
        stackFrames,
        rowCountHint: res !== null && res !== undefined ? 1 : 0,
      });
      return res;
    },
    async run(): Promise<RawD1Result> {
      const { culprit, stackFrames } = captureCallerCulprit(meta.prepCulprit, meta.prepFrames);
      await runPreflightGuard({
        rawBinding,
        sqlText: meta.sqlText,
        boundParams: meta.boundParams,
        culprit,
        stackFrames,
      });

      const res = await rawStmt.run();
      checkPostExecutionMeta({
        meta: res?.meta,
        sqlText: meta.sqlText,
        culprit,
        stackFrames,
      });
      return res;
    },
    async all<T = unknown>(): Promise<RawD1Result & { results: T[] }> {
      const { culprit, stackFrames } = captureCallerCulprit(meta.prepCulprit, meta.prepFrames);
      await runPreflightGuard({
        rawBinding,
        sqlText: meta.sqlText,
        boundParams: meta.boundParams,
        culprit,
        stackFrames,
      });

      const res = await rawStmt.all<T>();
      checkPostExecutionMeta({
        meta: res?.meta,
        sqlText: meta.sqlText,
        culprit,
        stackFrames,
        rowCountHint: Array.isArray(res?.results) ? res.results.length : 0,
      });
      return res;
    },
    async raw<T = unknown>(options?: { columnNames?: boolean }): Promise<T[]> {
      const { culprit, stackFrames } = captureCallerCulprit(meta.prepCulprit, meta.prepFrames);
      await runPreflightGuard({
        rawBinding,
        sqlText: meta.sqlText,
        boundParams: meta.boundParams,
        culprit,
        stackFrames,
      });

      // For non-JOIN SELECT queries (including Drizzle's default partial/full select `mode: "arrays"`),
      // use `.all()` so Cloudflare D1 exposes exact `meta.rows_read` even when 0 rows match or an aggregate scans N rows.
      const isNonJoinSelect =
        !options?.columnNames &&
        !/\bjoin\b/i.test(meta.sqlText) &&
        /^\s*(?:with\b[\s\S]*?\bselect|select)\b/i.test(meta.sqlText);

      if (isNonJoinSelect) {
        const res = await rawStmt.all<Record<string, unknown>>();
        checkPostExecutionMeta({
          meta: res?.meta,
          sqlText: meta.sqlText,
          culprit,
          stackFrames,
          rowCountHint: Array.isArray(res?.results) ? res.results.length : 0,
        });
        const results = (res?.results ?? []) as Array<Record<string, unknown>>;
        if (results.length === 0) return [];
        const keys = Object.keys(results[0]);
        const hasIntegerKey = keys.some((k) => /^(0|[1-9]\d*)$/.test(k));
        const expectedColCount = countTopLevelSelectColumns(meta.sqlText);
        if (!hasIntegerKey && (expectedColCount === null || keys.length === expectedColCount)) {
          return results.map((row) => Object.values(row) as unknown as T);
        }
        return rawStmt.raw<T>();
      }

      const rows = options ? await rawStmt.raw<T>(options) : await rawStmt.raw<T>();
      checkPostExecutionMeta({
        sqlText: meta.sqlText,
        culprit,
        stackFrames,
        rowCountHint: Array.isArray(rows) ? rows.length : 0,
      });
      return rows;
    },
  };

  return wrapped;
}

export function wrapD1BindingWithGuard<T extends AnyD1Database>(binding: T): T {
  const b = binding as unknown as Record<string | symbol, unknown>;
  if (!binding || b[GUARDED_BINDING]) return binding;

  const rawPrepare = (b.prepare as (sql: string) => RawD1PreparedStatement).bind(binding);
  const rawBatch =
    typeof b.batch === "function"
      ? (b.batch as (stmts: RawD1PreparedStatement[]) => Promise<RawD1Result[]>).bind(binding)
      : null;
  const rawExec =
    typeof b.exec === "function"
      ? (b.exec as (sql: string) => Promise<unknown>).bind(binding)
      : null;

  const proxy = new Proxy(binding as unknown as object, {
    get(target, prop, receiver) {
      if (prop === GUARDED_BINDING) return true;

      if (prop === "prepare") {
        return (sqlText: string) => {
          const { culprit, stackFrames } = captureCallerCulprit();
          const rawStmt = rawPrepare(sqlText);
          return wrapPreparedStatement(binding, rawStmt, {
            sqlText,
            boundParams: [],
            prepCulprit: culprit,
            prepFrames: stackFrames,
          });
        };
      }

      if (prop === "batch" && rawBatch) {
        return async (statements: Array<RawD1PreparedStatement & { [RAW_STMT]?: RawD1PreparedStatement; [STMT_META]?: TrackedStmtMeta }>) => {
          const { culprit, stackFrames } = captureCallerCulprit();
          const nativeStmts: RawD1PreparedStatement[] = [];
          const metas: Array<TrackedStmtMeta | null> = [];

          for (const stmt of statements) {
            const meta = stmt && typeof stmt === "object" && STMT_META in stmt ? stmt[STMT_META] ?? null : null;
            metas.push(meta);
            nativeStmts.push(stmt && typeof stmt === "object" && RAW_STMT in stmt && stmt[RAW_STMT] ? stmt[RAW_STMT]! : stmt);
            if (meta) {
              await runPreflightGuard({
                rawBinding: binding,
                sqlText: meta.sqlText,
                boundParams: meta.boundParams,
                culprit: meta.prepCulprit || culprit,
                stackFrames: meta.prepFrames?.length ? meta.prepFrames : stackFrames,
              });
            }
          }

          const results = await rawBatch(nativeStmts);
          let batchRead = 0;
          let batchWritten = 0;
          let worstRead = 0;
          let worstSql = "";
          let worstCulprit = culprit;
          let worstFrames = stackFrames;

          for (let i = 0; i < results.length; i++) {
            const r = results[i];
            const read = Number(r?.meta?.rows_read ?? (Array.isArray(r?.results) ? r.results.length : 0));
            const written = Number(r?.meta?.rows_written ?? 0);
            batchRead += read;
            batchWritten += written;
            const meta = metas[i];
            if (read + written >= worstRead) {
              worstRead = read + written;
              worstSql = meta?.sqlText ?? `[batch item #${i}]`;
              worstCulprit = meta?.prepCulprit || culprit;
              worstFrames = meta?.prepFrames?.length ? meta.prepFrames : stackFrames;
            }
            checkPostExecutionMeta({
              meta: r?.meta,
              sqlText: meta?.sqlText ?? `[batch item #${i}]`,
              culprit: meta?.prepCulprit || culprit,
              stackFrames: meta?.prepFrames?.length ? meta.prepFrames : stackFrames,
              rowCountHint: Array.isArray(r?.results) ? r.results.length : 0,
            });
          }

          if (batchRead > MAX_D1_QUERY_ROWS || batchWritten > MAX_D1_QUERY_ROWS) {
            tripAndThrow({
              reason: "BATCH_EXCEEDED",
              sqlSignature: normalizeSqlSignature(worstSql),
              sqlPreview: sanitizeSqlPreview(worstSql),
              culprit: worstCulprit,
              stackFrames: worstFrames,
              rowsRead: batchRead,
              rowsWritten: batchWritten,
              detail: `D1 batch of ${statements.length} queries touched ${batchRead.toLocaleString()} read / ${batchWritten.toLocaleString()} written rows (limit ${MAX_D1_QUERY_ROWS.toLocaleString()}).`,
              tripCircuit: false,
            });
          }

          return results;
        };
      }

      if (prop === "exec" && rawExec) {
        return async (sqlText: string) => {
          const { culprit, stackFrames } = captureCallerCulprit();
          await runPreflightGuard({
            rawBinding: binding,
            sqlText,
            boundParams: [],
            culprit,
            stackFrames,
          });
          return rawExec(sqlText);
        };
      }

      if (prop === "withSession" && typeof (target as Record<string, unknown>).withSession === "function") {
        const origWithSession = ((target as Record<string, unknown>).withSession as (...args: unknown[]) => AnyD1Database).bind(target);
        return (...args: unknown[]) => wrapD1BindingWithGuard(origWithSession(...args));
      }

      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

  return proxy as T;
}
