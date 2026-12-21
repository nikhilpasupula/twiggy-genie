import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { SCHEMA_SQL } from "./schema.js";

export type SqliteDb = Database.Database;

let instance: SqliteDb | null = null;

export function openDatabase(dbPath: string = config.databaseUrl): SqliteDb {
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new Database(dbPath);
  db.exec(SCHEMA_SQL);
  return db;
}

export function getDb(): SqliteDb {
  if (!instance) {
    instance = openDatabase(config.databaseUrl);
  }
  return instance;
}

export function setDb(db: SqliteDb): void {
  instance = db;
}

export function closeDb(): void {
  if (instance) {
    instance.close();
    instance = null;
  }
}
