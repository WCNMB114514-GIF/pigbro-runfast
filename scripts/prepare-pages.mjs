import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const outputRoot = join(projectRoot, "dist");
const page = join(outputRoot, "pages/index.html");

mkdirSync(outputRoot, { recursive: true });
copyFileSync(page, join(outputRoot, "index.html"));
