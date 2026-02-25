export interface AppConfig {
  databasePath: string;
  cachePath: string;
  logLevel: "debug" | "info" | "warn" | "error";
}
