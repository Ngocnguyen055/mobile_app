import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import app from "./app.json";

loadEnv({ path: resolve(__dirname, "../.env") });
export default app.expo;
