import { createRequire } from "node:module";
import { Pool } from "pg";

export interface DatabaseClient {
  dialect: "sqlite" | "postgres";
  exec(sql: string): Promise<void>;
  run(sql: string, params?: unknown[]): Promise<void>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

export function toPgPlaceholders(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = "";

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "'";
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (ch === "?" && !inSingleQuote) {
      index += 1;
      out += `$${index}`;
      continue;
    }
    out += ch;
  }

  return out;
}

class SqliteAdapter implements DatabaseClient {
  public readonly dialect = "sqlite" as const;
  private readonly db: SqliteDb;

  constructor(filename: string) {
    const req = createRequire(__filename);
    const sqlite = req("node:sqlite") as {
      DatabaseSync: new (path: string) => SqliteDb;
    };
    this.db = new sqlite.DatabaseSync(filename);
    this.db.exec("PRAGMA journal_mode = WAL;");
  }

  async exec(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    this.db.prepare(sql).run(...params);
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | undefined> {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }

  async all<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[];
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

class PostgresAdapter implements DatabaseClient {
  public readonly dialect = "postgres" as const;
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async run(sql: string, params: unknown[] = []): Promise<void> {
    await this.pool.query(toPgPlaceholders(sql), params);
  }

  async get<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T | undefined> {
    const res = await this.pool.query(toPgPlaceholders(sql), params);
    return res.rows[0] as T | undefined;
  }

  async all<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const res = await this.pool.query(toPgPlaceholders(sql), params);
    return res.rows as T[];
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createPortalDatabase(options?: {
  mode?: "sqlite" | "postgres";
  sqlitePath?: string;
  postgresUrl?: string;
}): Promise<DatabaseClient> {
  const mode =
    options?.mode ??
    (process.env.STORAGE_MODE === "postgres" ? "postgres" : "sqlite");

  const db: DatabaseClient =
    mode === "postgres"
      ? new PostgresAdapter(
          options?.postgresUrl ??
            process.env.DATABASE_URL ??
            `postgres://${process.env.POSTGRES_USER ?? "backstage"}:${process.env.POSTGRES_PASSWORD ?? "backstage"}@${process.env.POSTGRES_HOST ?? "localhost"}:${process.env.POSTGRES_PORT ?? "5432"}/${process.env.POSTGRES_DB ?? "ai_dev_portal"}`,
        )
      : new SqliteAdapter(options?.sqlitePath ?? ":memory:");

  await db.exec(`
    CREATE TABLE IF NOT EXISTS autonomy_policies (
      entity_ref TEXT PRIMARY KEY,
      mode TEXT NOT NULL,
      risk_tier TEXT NOT NULL,
      max_daily_ai_cost_usd REAL NOT NULL,
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS autonomy_audit_log (
      id TEXT PRIMARY KEY,
      entity_ref TEXT NOT NULL,
      previous_mode TEXT NOT NULL,
      new_mode TEXT NOT NULL,
      risk_tier TEXT NOT NULL,
      actor TEXT NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_action_logs (
      id TEXT PRIMARY KEY,
      entity_ref TEXT NOT NULL,
      action_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_hash TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL,
      completion_tokens INTEGER NOT NULL,
      cost_usd REAL NOT NULL,
      summary TEXT NOT NULL,
      generated_content TEXT NOT NULL,
      accepted INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dora_deployments (
      id TEXT PRIMARY KEY,
      entity_ref TEXT NOT NULL,
      cloud TEXT NOT NULL,
      provider TEXT NOT NULL,
      pipeline_id TEXT NOT NULL,
      commit_sha TEXT NOT NULL,
      env TEXT NOT NULL,
      status TEXT NOT NULL,
      lead_time_seconds INTEGER NOT NULL,
      deploy_cost_usd REAL NOT NULL,
      deployed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dora_incidents (
      id TEXT PRIMARY KEY,
      entity_ref TEXT NOT NULL,
      severity TEXT NOT NULL,
      title TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      resolved_at TEXT,
      cause_deployment_id TEXT
    );

    CREATE TABLE IF NOT EXISTS pipeline_scan_results (
      id TEXT PRIMARY KEY,
      entity_ref TEXT NOT NULL,
      cloud TEXT NOT NULL,
      provider TEXT NOT NULL,
      pipeline_id TEXT NOT NULL,
      run_number INTEGER NOT NULL,
      status TEXT NOT NULL,
      deploy_target TEXT NOT NULL,
      stages_json TEXT NOT NULL,
      sast_findings INTEGER NOT NULL,
      vuln_critical INTEGER NOT NULL,
      vuln_high INTEGER NOT NULL,
      iac_failed INTEGER NOT NULL,
      sbom_uri TEXT NOT NULL,
      cosign_verified INTEGER NOT NULL,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_services (
      entity_ref TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      owner TEXT NOT NULL,
      system_name TEXT NOT NULL,
      cloud TEXT NOT NULL,
      cost_center TEXT NOT NULL,
      pipeline_provider TEXT NOT NULL,
      pipeline_id TEXT NOT NULL,
      slo_target TEXT NOT NULL,
      autonomy_mode TEXT NOT NULL,
      risk_tier TEXT NOT NULL,
      repo_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}
