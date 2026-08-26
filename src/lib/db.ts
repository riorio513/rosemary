import { Pool } from "pg";

const globalForPg = globalThis as unknown as { rosemaryPool?: Pool };

export const pool =
  globalForPg.rosemaryPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 30_000,
  });

if (process.env.NODE_ENV !== "production") globalForPg.rosemaryPool = pool;
