import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const config = path.join(root, "projects.path");
export const projects =
  process.env.MOTIONCRAFT_PROJECTS ||
  (fs.existsSync(config) && fs.readFileSync(config, "utf8").trim()) ||
  path.join(root, "projects");
