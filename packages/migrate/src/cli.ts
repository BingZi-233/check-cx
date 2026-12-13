import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getSql } from "@check-cx/db";
import { migrate } from "./migrate.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const envLocal = join(root, ".env.local");
const envFile = join(root, ".env");
if (existsSync(envLocal)) process.loadEnvFile(envLocal);
else if (existsSync(envFile)) process.loadEnvFile(envFile);

try {
  await migrate();
  console.log("[migrate] 数据库迁移完成");
  await getSql().end();
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
