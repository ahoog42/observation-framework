import * as path from "path";
import { AppConfig } from "../types/config";

const LOG_LEVELS: ReadonlyArray<AppConfig["logLevel"]> = [
  "debug",
  "info",
  "warn",
  "error",
];

function validateLogLevel(value: string | undefined): AppConfig["logLevel"] | undefined {
  if (!value) return undefined;
  if (LOG_LEVELS.includes(value as AppConfig["logLevel"])) {
    return value as AppConfig["logLevel"];
  }
  console.warn(
    `Invalid LOG_LEVEL "${value}". Must be one of: ${LOG_LEVELS.join(", ")}. Defaulting to "info".`
  );
  return undefined;
}

export function loadConfig(overrides?: Partial<AppConfig>): AppConfig {
  return {
    databasePath:
      overrides?.databasePath ??
      process.env.DATABASE_PATH ??
      path.join("data", "observation-framework.db"),
    cachePath:
      overrides?.cachePath ??
      process.env.CACHE_PATH ??
      path.join("data", "cache"),
    logLevel:
      overrides?.logLevel ??
      validateLogLevel(process.env.LOG_LEVEL) ??
      "info",
  };
}
