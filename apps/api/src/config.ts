import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");

dotenv.config({ path: path.join(REPO_ROOT, ".env") });
dotenv.config();

function parseBool(val: string | undefined, fallback: boolean): boolean {
  if (val === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(val.trim().toLowerCase());
}

function parseIntEnv(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const n = Number.parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  port: parseIntEnv(process.env.PORT, 3001),
  host: process.env.HOST ?? "0.0.0.0",
  nodeEnv: process.env.NODE_ENV ?? "development",
  databaseUrl: process.env.DATABASE_URL ?? path.join(REPO_ROOT, "data", "twiggy.sqlite"),
  datasetDir: process.env.DATASET_DIR ?? path.join(REPO_ROOT, "dataset"),
  jwtSecret:
    process.env.JWT_SECRET ?? "dev-change-this-secret-to-a-long-random-string-in-production",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "24h",
  // Gemini Genie runtime configuration (Phase 4)
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-helium",
  geminiThinkingLevel: (process.env.GEMINI_THINKING_LEVEL ?? "medium") as
    | "minimal"
    | "low"
    | "medium"
    | "high",
  mcpServerUrl: process.env.MCP_SERVER_URL ?? "",
  agentMaxRounds: parseIntEnv(process.env.AGENT_MAX_ROUNDS, 8),
  // Simulator & store hours
  simStageSeconds: parseIntEnv(process.env.SIM_STAGE_SECONDS, 10),
  simSweepMs: parseIntEnv(process.env.SIM_SWEEP_MS, 2000),
  enforceOpenHours: parseBool(process.env.ENFORCE_OPEN_HOURS, false),
  // Two-phase confirmation
  previewTtlSeconds: parseIntEnv(process.env.PREVIEW_TTL_SECONDS, 300),
  highValueThresholdInr: parseIntEnv(process.env.HIGH_VALUE_THRESHOLD_INR, 2000),
};
