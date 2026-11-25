import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema";

// Netlify Database configures the connection automatically — no connection string needed.
// The client is created lazily on first use so that importing this module during
// `next build` (when Next.js collects route configuration) never requires a connection.
const createDb = () => drizzle({ schema });
type Database = ReturnType<typeof createDb>;

const globalForDb = globalThis as typeof globalThis & { __examlyDb?: Database };

function getDb(): Database {
  if (!globalForDb.__examlyDb) {
    globalForDb.__examlyDb = createDb();
  }
  return globalForDb.__examlyDb;
}

export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
