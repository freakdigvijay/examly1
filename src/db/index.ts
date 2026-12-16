import { randomUUID } from "crypto";
import { Column, getTableColumns, getTableName, is, Param, SQL, StringChunk, Table } from "drizzle-orm";
import { drizzle, type AnyD1Database, type DrizzleD1Database } from "drizzle-orm/d1";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import * as schema from "./schema";
import {
  D1RowLimitExceededError,
  MAX_D1_QUERY_ROWS,
  getRecentD1GuardAlerts,
  recordAndCheckMemoryScan,
  runWithD1RowBudget,
  unwrapD1RowLimitError,
  wrapD1BindingWithGuard,
  wrapDrizzleWithCallerTracking,
} from "./query-guard";

export {
  D1RowLimitExceededError,
  MAX_D1_QUERY_ROWS,
  getRecentD1GuardAlerts,
  runWithD1RowBudget,
  unwrapD1RowLimitError,
};

export type Database = DrizzleD1Database;
type Row = Record<string, unknown>;
type ColumnWithTable = Column & { table?: Table };

const d1DbCache = new WeakMap<object, Database>();
const guardedBindingCache = new WeakMap<object, AnyD1Database>();

const globalForDb = globalThis as typeof globalThis & {
  __examlyMemoryDb?: Database;
  __examlyMemoryStore?: Map<string, Row[]>;
  __examlySerialCounter?: Record<string, number>;
};

function getTableColumnMap(table: Table): Record<string, string> {
  const cols = getTableColumns(table);
  const map: Record<string, string> = {};
  for (const [jsKey, col] of Object.entries(cols)) {
    map[col.name] = jsKey;
  }
  return map;
}

const tableRegistry = new Map<string, Table>([
  [getTableName(schema.users), schema.users],
  [getTableName(schema.sessions), schema.sessions],
  [getTableName(schema.passwordResets), schema.passwordResets],
  [getTableName(schema.questions), schema.questions],
  [getTableName(schema.examQuestions), schema.examQuestions],
  [getTableName(schema.testAttempts), schema.testAttempts],
  [getTableName(schema.newsletterSubscribers), schema.newsletterSubscribers],
  [getTableName(schema.paymentOrders), schema.paymentOrders],
  [getTableName(schema.paymentSettings), schema.paymentSettings],
  [getTableName(schema.systemSettings), schema.systemSettings],
  [getTableName(schema.mockTests), schema.mockTests],
  [getTableName(schema.aiUsageLogs), schema.aiUsageLogs],
  [getTableName(schema.supportThreads), schema.supportThreads],
  [getTableName(schema.supportMessages), schema.supportMessages],
  [getTableName(schema.catalogDocuments), schema.catalogDocuments],
  [getTableName(schema.appStats), schema.appStats],
  [getTableName(schema.leaderboardFakeUsers), schema.leaderboardFakeUsers],
]);

function applyDefaults(table: Table, values: Row): Row {
  const cols = getTableColumns(table);
  const row: Row = { ...values };
  for (const [jsKey, col] of Object.entries(cols)) {
    if (row[jsKey] === undefined) {
      if (col.defaultFn) {
        row[jsKey] = col.defaultFn();
      } else if (col.primary && col.dataType === "string") {
        row[jsKey] = randomUUID();
      } else if (col.columnType === "SQLiteTimestamp" && col.hasDefault) {
        row[jsKey] = new Date();
      } else if (col.default !== undefined && !is(col.default, SQL)) {
        row[jsKey] = Array.isArray(col.default)
          ? [...col.default]
          : typeof col.default === "object" && col.default !== null
            ? { ...(col.default as Record<string, unknown>) }
            : col.default;
      } else {
        row[jsKey] = null;
      }
    }
  }
  return row;
}

type Token =
  | { kind: "op"; op: string }
  | { kind: "col"; tableName: string; jsKey: string }
  | { kind: "val"; value: unknown }
  | { kind: "vals"; values: unknown[] };

function chunkText(chunk: StringChunk): string {
  const val = chunk.value as unknown;
  return Array.isArray(val) ? val.join("") : String(val ?? "");
}

function resolveColMeta(col: Column): { tableName: string; jsKey: string } {
  const tbl = (col as ColumnWithTable).table;
  const tName = tbl ? getTableName(tbl) : "";
  const registered = (tName ? tableRegistry.get(tName) : undefined) ?? tbl;
  const colMap = registered ? getTableColumnMap(registered) : {};
  return { tableName: tName, jsKey: colMap[col.name] ?? col.name };
}

function tokenizeSql(expr: SQL): Token[] {
  const tokens: Token[] = [];

  function pushText(raw: string) {
    const pattern = /\bnot\s+in\b|\bis\s+not\s+null\b|\bis\s+null\b|1\s*=\s*0|1\s*=\s*1|\band\b|\bor\b|\bnot\b|\bin\b|<>|>=|<=|=|>|<|\(|\)/gi;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(raw)) !== null) {
      const normalized = match[0].toLowerCase().replace(/\s+/g, " ");
      tokens.push({ kind: "op", op: normalized });
    }
  }

  function walk(chunk: unknown) {
    if (chunk === null || chunk === undefined) return;
    if (is(chunk, StringChunk)) {
      pushText(chunkText(chunk));
    } else if (is(chunk, SQL)) {
      for (const inner of chunk.queryChunks) walk(inner);
    } else if (is(chunk, Column)) {
      const meta = resolveColMeta(chunk);
      tokens.push({ kind: "col", tableName: meta.tableName, jsKey: meta.jsKey });
    } else if (is(chunk, Param)) {
      tokens.push({ kind: "val", value: chunk.value });
    } else if (Array.isArray(chunk)) {
      const values = chunk.map((item) => (is(item, Param) ? item.value : item));
      tokens.push({ kind: "vals", values });
    } else if (typeof chunk === "string") {
      pushText(chunk);
    } else {
      tokens.push({ kind: "val", value: chunk });
    }
  }

  walk(expr);
  return tokens;
}

function extractSqlRawText(expr: SQL): string {
  const parts: string[] = [];
  function walk(chunk: unknown) {
    if (chunk === null || chunk === undefined) return;
    if (is(chunk, StringChunk)) parts.push(chunkText(chunk));
    else if (is(chunk, SQL)) {
      for (const inner of chunk.queryChunks) walk(inner);
    } else if (typeof chunk === "string") {
      parts.push(chunk);
    }
  }
  walk(expr);
  return parts.join(" ").toLowerCase();
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Date && typeof b === "string") return a.getTime() === new Date(b).getTime();
  if (typeof a === "string" && b instanceof Date) return new Date(a).getTime() === b.getTime();
  return a === b;
}

function compareValues(a: unknown, b: unknown): number {
  const va = a instanceof Date ? a.getTime() : a;
  const vb = b instanceof Date ? b.getTime() : b;
  if (typeof va === "number" && typeof vb === "number") return va - vb;
  return String(va ?? "").localeCompare(String(vb ?? ""));
}

function evaluateCondition(expr: SQL | undefined, rowMap: Record<string, Row>): boolean {
  if (!expr) return true;
  const tokens = tokenizeSql(expr);
  if (!tokens.length) return true;
  let pos = 0;

  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function resolveOperand(): unknown {
    const tok = next();
    if (!tok) return undefined;
    if (tok.kind === "col") return rowMap[tok.tableName]?.[tok.jsKey];
    if (tok.kind === "val") return tok.value;
    return undefined;
  }

  function parseOr(): boolean {
    let left = parseAnd();
    while (peek()?.kind === "op" && (peek() as { kind: "op"; op: string }).op === "or") {
      next();
      const right = parseAnd();
      left = left || right;
    }
    return left;
  }

  function parseAnd(): boolean {
    let left = parseNot();
    while (peek()?.kind === "op" && (peek() as { kind: "op"; op: string }).op === "and") {
      next();
      const right = parseNot();
      left = left && right;
    }
    return left;
  }

  function parseNot(): boolean {
    if (peek()?.kind === "op" && (peek() as { kind: "op"; op: string }).op === "not") {
      next();
      return !parseNot();
    }
    return parsePrimary();
  }

  function parsePrimary(): boolean {
    const tok = peek();
    if (!tok) return true;

    if (tok.kind === "op") {
      if (tok.op === "(") {
        next();
        const res = parseOr();
        if (peek()?.kind === "op" && (peek() as { kind: "op"; op: string }).op === ")") next();
        return res;
      }
      if (tok.op === "1 = 0") {
        next();
        return false;
      }
      if (tok.op === "1 = 1") {
        next();
        return true;
      }
    }

    if (tok.kind === "col") {
      next();
      const lhs = rowMap[tok.tableName]?.[tok.jsKey];
      const opTok = peek();
      if (!opTok || opTok.kind !== "op") return Boolean(lhs);
      next();
      switch (opTok.op) {
        case "is null":
          return lhs === null || lhs === undefined;
        case "is not null":
          return lhs !== null && lhs !== undefined;
        case "=": {
          const rhs = resolveOperand();
          if (lhs === null || lhs === undefined || rhs === null || rhs === undefined) return false;
          return valuesEqual(lhs, rhs);
        }
        case "<>": {
          const rhs = resolveOperand();
          if (lhs === null || lhs === undefined || rhs === null || rhs === undefined) return false;
          return !valuesEqual(lhs, rhs);
        }
        case ">": {
          const rhs = resolveOperand();
          return compareValues(lhs, rhs) > 0;
        }
        case ">=": {
          const rhs = resolveOperand();
          return compareValues(lhs, rhs) >= 0;
        }
        case "<": {
          const rhs = resolveOperand();
          return compareValues(lhs, rhs) < 0;
        }
        case "<=": {
          const rhs = resolveOperand();
          return compareValues(lhs, rhs) <= 0;
        }
        case "in": {
          const valTok = next();
          const list = valTok?.kind === "vals" ? valTok.values : valTok?.kind === "val" && Array.isArray(valTok.value) ? valTok.value : [];
          return list.some((v) => valuesEqual(lhs, v));
        }
        case "not in": {
          const valTok = next();
          const list = valTok?.kind === "vals" ? valTok.values : valTok?.kind === "val" && Array.isArray(valTok.value) ? valTok.value : [];
          return !list.some((v) => valuesEqual(lhs, v));
        }
        default:
          return true;
      }
    }

    next();
    return true;
  }

  return parseOr();
}

function evaluateAggregateSelection(
  selection: Record<string, unknown>,
  rowMaps: Array<Record<string, Row>>
): Row {
  const result: Row = {};
  for (const [alias, target] of Object.entries(selection)) {
    if (is(target, SQL)) {
      const raw = extractSqlRawText(target);
      const colTok = tokenizeSql(target).find((t): t is Extract<Token, { kind: "col" }> => t.kind === "col");
      const nums = colTok
        ? rowMaps
            .map((m) => Number(m[colTok.tableName]?.[colTok.jsKey]))
            .filter((n) => Number.isFinite(n))
        : [];
      if (raw.includes("min(")) {
        result[alias] = nums.length ? Math.min(...nums) : raw.includes("coalesce") ? 0 : null;
      } else if (raw.includes("max(")) {
        result[alias] = nums.length ? Math.max(...nums) : raw.includes("coalesce") ? 0 : null;
      } else if (raw.includes("count(")) {
        result[alias] = rowMaps.length;
      } else {
        result[alias] = null;
      }
    } else if (is(target, Column)) {
      const meta = resolveColMeta(target);
      result[alias] = rowMaps[0]?.[meta.tableName]?.[meta.jsKey] ?? null;
    } else {
      result[alias] = null;
    }
  }
  return result;
}

function projectFields(selection: Record<string, unknown> | undefined, rowMap: Record<string, Row>, defaultTableName: string): Row {
  if (!selection) return { ...rowMap[defaultTableName] };
  const result: Row = {};
  for (const [alias, target] of Object.entries(selection)) {
    if (is(target, Column)) {
      const meta = resolveColMeta(target);
      result[alias] = rowMap[meta.tableName]?.[meta.jsKey];
    } else if (is(target, Table)) {
      result[alias] = { ...rowMap[getTableName(target)] };
    } else {
      result[alias] = target;
    }
  }
  return result;
}

function createMemoryDb(): Database {
  if (!globalForDb.__examlyMemoryStore) {
    globalForDb.__examlyMemoryStore = new Map<string, Row[]>();
  }
  const store = globalForDb.__examlyMemoryStore;
  const getRows = (table: Table): Row[] => {
    const name = getTableName(table);
    let rows = store.get(name);
    if (!rows) {
      rows = [];
      store.set(name, rows);
    }
    return rows;
  };

  const api = {
    async run() {
      return { success: true, meta: { changes: 0, duration: 0, last_row_id: 0 } };
    },
    async get() {
      return { "1": 1 };
    },
    async all() {
      return [];
    },
    async values() {
      return [];
    },
    async batch(queries: ReadonlyArray<PromiseLike<unknown>>) {
      return Promise.all(queries);
    },
    select(fields?: Record<string, unknown>) {
      let baseTable: Table | null = null;
      const joins: Array<{ table: Table; on?: SQL }> = [];
      let whereExpr: SQL | undefined;
      let groupCols: Array<{ tableName: string; jsKey: string }> = [];
      let orderCols: Array<{ tableName: string; jsKey: string; desc: boolean }> = [];
      let limitCount: number | undefined;
      let offsetCount = 0;

      const execSelect = async () => {
        if (!baseTable) return [];
        const baseName = getTableName(baseTable);
        const baseRows = getRows(baseTable);
        let scannedRows = baseRows.length;
        let rowMaps: Array<Record<string, Row>> = baseRows.map((r) => ({ [baseName]: r }));

        for (const j of joins) {
          const joinName = getTableName(j.table);
          const joinRows = getRows(j.table);
          scannedRows += rowMaps.length * joinRows.length;
          recordAndCheckMemoryScan({
            rowsScanned: scannedRows,
            sqlPreview: `SELECT FROM ${baseName} JOIN ${joinName}`,
          });
          const nextMaps: Array<Record<string, Row>> = [];
          for (const map of rowMaps) {
            for (const jr of joinRows) {
              const combined = { ...map, [joinName]: jr };
              if (!j.on || evaluateCondition(j.on, combined)) {
                nextMaps.push(combined);
              }
            }
          }
          rowMaps = nextMaps;
        }

        recordAndCheckMemoryScan({
          rowsScanned: scannedRows,
          sqlPreview: `SELECT FROM ${baseName}`,
        });

        if (whereExpr) {
          rowMaps = rowMaps.filter((m) => evaluateCondition(whereExpr, m));
        }

        const hasAggSql = Boolean(
          fields &&
            Object.values(fields).some((v) => {
              if (!is(v, SQL)) return false;
              const r = extractSqlRawText(v);
              return r.includes("count(") || r.includes("min(") || r.includes("max(") || r.includes("sum(") || r.includes("avg(");
            })
        );

        if (groupCols.length > 0 && fields) {
          const buckets = new Map<string, Array<Record<string, Row>>>();
          for (const m of rowMaps) {
            const key = JSON.stringify(groupCols.map((gc) => m[gc.tableName]?.[gc.jsKey] ?? null));
            const list = buckets.get(key) ?? [];
            list.push(m);
            buckets.set(key, list);
          }
          let grouped = Array.from(buckets.values()).map((bucket) => evaluateAggregateSelection(fields, bucket));
          if (offsetCount > 0 || limitCount !== undefined) {
            grouped = grouped.slice(offsetCount, limitCount !== undefined ? offsetCount + limitCount : undefined);
          }
          return grouped;
        }

        if (hasAggSql && fields) {
          return [evaluateAggregateSelection(fields, rowMaps)];
        }

        if (orderCols.length) {
          rowMaps.sort((a, b) => {
            for (const oc of orderCols) {
              const cmp = compareValues(a[oc.tableName]?.[oc.jsKey], b[oc.tableName]?.[oc.jsKey]);
              if (cmp !== 0) return oc.desc ? -cmp : cmp;
            }
            return 0;
          });
        }

        if (offsetCount > 0 || limitCount !== undefined) {
          rowMaps = rowMaps.slice(offsetCount, limitCount !== undefined ? offsetCount + limitCount : undefined);
        }

        return rowMaps.map((m) => projectFields(fields, m, baseName));
      };

      const builder: Record<string, unknown> = {
        from(table: Table) {
          baseTable = table;
          return builder;
        },
        innerJoin(table: Table, on: SQL) {
          joins.push({ table, on });
          return builder;
        },
        where(cond: SQL | undefined) {
          whereExpr = cond;
          return builder;
        },
        groupBy(...args: Column[]) {
          groupCols = args.filter((a) => is(a, Column)).map((col) => resolveColMeta(col));
          return builder;
        },
        orderBy(...args: Array<Column | SQL>) {
          const parsed: Array<{ tableName: string; jsKey: string; desc: boolean }> = [];
          for (const arg of args) {
            if (is(arg, Column)) {
              const meta = resolveColMeta(arg);
              parsed.push({ tableName: meta.tableName, jsKey: meta.jsKey, desc: false });
            } else if (is(arg, SQL)) {
              const tokens = tokenizeSql(arg);
              const colTok = tokens.find((t): t is Extract<Token, { kind: "col" }> => t.kind === "col");
              const isDesc = arg.queryChunks.some((c) => is(c, StringChunk) && chunkText(c).toLowerCase().includes("desc"));
              if (colTok) parsed.push({ tableName: colTok.tableName, jsKey: colTok.jsKey, desc: isDesc });
            }
          }
          orderCols = parsed;
          return builder;
        },
        limit(n: number) {
          limitCount = n;
          return builder;
        },
        offset(n: number) {
          offsetCount = Math.max(0, n);
          return builder;
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execSelect().then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
    insert(table: Table) {
      let pendingValues: Row[] = [];
      let conflictConfig: { target: Column | Column[]; set: Row } | null = null;
      let shouldReturn = false;

      const execInsert = async () => {
        const rows = getRows(table);
        const inserted: Row[] = [];
        const targetKeys = conflictConfig
          ? (Array.isArray(conflictConfig.target) ? conflictConfig.target : [conflictConfig.target]).map(
              (c) => resolveColMeta(c).jsKey
            )
          : [];

        for (const v of pendingValues) {
          const row = applyDefaults(table, v);
          if (conflictConfig && targetKeys.length > 0) {
            const match = rows.find((existing) =>
              targetKeys.every((k) => existing[k] !== undefined && valuesEqual(existing[k], row[k]))
            );
            if (match) {
              for (const [k, patchVal] of Object.entries(conflictConfig.set)) {
                if (patchVal !== undefined) match[k] = patchVal;
              }
              inserted.push({ ...match });
              continue;
            }
          }
          rows.push(row);
          inserted.push({ ...row });
        }
        return shouldReturn ? inserted : [];
      };

      const builder: Record<string, unknown> = {
        values(vals: Row | Row[]) {
          pendingValues = Array.isArray(vals) ? vals : [vals];
          return builder;
        },
        onConflictDoUpdate(cfg: { target: Column | Column[]; set: Row }) {
          conflictConfig = cfg;
          return builder;
        },
        returning() {
          shouldReturn = true;
          return builder;
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execInsert().then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
    update(table: Table) {
      let patch: Row = {};
      let whereExpr: SQL | undefined;
      let shouldReturn = false;

      const execUpdate = async () => {
        const tName = getTableName(table);
        const rows = getRows(table);
        recordAndCheckMemoryScan({
          rowsScanned: rows.length,
          sqlPreview: `UPDATE ${tName}`,
        });
        const updated: Row[] = [];
        for (const row of rows) {
          if (evaluateCondition(whereExpr, { [tName]: row })) {
            for (const [k, v] of Object.entries(patch)) {
              if (v !== undefined) row[k] = v;
            }
            updated.push({ ...row });
          }
        }
        return shouldReturn ? updated : [];
      };

      const builder: Record<string, unknown> = {
        set(vals: Row) {
          patch = vals;
          return builder;
        },
        where(cond: SQL | undefined) {
          whereExpr = cond;
          return builder;
        },
        returning() {
          shouldReturn = true;
          return builder;
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execUpdate().then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
    delete(table: Table) {
      let whereExpr: SQL | undefined;

      const execDelete = async () => {
        const tName = getTableName(table);
        const rows = getRows(table);
        recordAndCheckMemoryScan({
          rowsScanned: rows.length,
          sqlPreview: `DELETE FROM ${tName}`,
        });
        const kept = rows.filter((row) => !evaluateCondition(whereExpr, { [tName]: row }));
        store.set(tName, kept);
        return [];
      };

      const builder: Record<string, unknown> = {
        where(cond: SQL | undefined) {
          whereExpr = cond;
          return builder;
        },
        then<TResult1 = Row[], TResult2 = never>(
          onfulfilled?: ((value: Row[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return execDelete().then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return api as unknown as Database;
}

function wrapCachedBinding(rawBinding: AnyD1Database): AnyD1Database {
  const cached = guardedBindingCache.get(rawBinding as unknown as object);
  if (cached) return cached;
  const wrapped = wrapD1BindingWithGuard(rawBinding);
  guardedBindingCache.set(rawBinding as unknown as object, wrapped);
  return wrapped;
}

export function getD1Binding(): AnyD1Database | null {
  try {
    const ctx = getCloudflareContext();
    const binding = (ctx?.env as { DB?: AnyD1Database } | undefined)?.DB;
    return binding ? wrapCachedBinding(binding) : null;
  } catch {
    return null;
  }
}

export function isD1Configured(): boolean {
  return Boolean(getD1Binding());
}

export function getDb(): Database {
  const binding = getD1Binding();
  if (binding) {
    const cached = d1DbCache.get(binding as unknown as object);
    if (cached) return cached;
    const instance = wrapDrizzleWithCallerTracking(drizzle(binding));
    d1DbCache.set(binding as unknown as object, instance);
    return instance;
  }

  if (!globalForDb.__examlyMemoryDb) {
    console.warn("[AllIndiamocktest] Cloudflare D1 binding `DB` unavailable — using in-memory AllIndiamocktest store");
    globalForDb.__examlyMemoryDb = wrapDrizzleWithCallerTracking(createMemoryDb());
  }
  return globalForDb.__examlyMemoryDb;
}

export async function getD1BindingAsync(): Promise<AnyD1Database | null> {
  try {
    const ctx = await getCloudflareContext({ async: true });
    const rawBinding = (ctx?.env as { DB?: AnyD1Database } | undefined)?.DB;
    if (rawBinding) {
      return wrapCachedBinding(rawBinding);
    }
  } catch {
    // Outside Cloudflare async context; fall back below
  }
  return getD1Binding();
}

export async function getDbAsync(): Promise<Database> {
  const binding = await getD1BindingAsync();
  if (binding) {
    const cached = d1DbCache.get(binding as unknown as object);
    if (cached) return cached;
    const instance = wrapDrizzleWithCallerTracking(drizzle(binding));
    d1DbCache.set(binding as unknown as object, instance);
    return instance;
  }
  return getDb();
}

export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
