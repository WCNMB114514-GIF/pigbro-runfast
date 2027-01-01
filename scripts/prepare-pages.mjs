import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const outputRoot = join(projectRoot, "dist");
const page = join(outputRoot, "pages/index.html");
const html = readFileSync(page, "utf8").replace(
  '<script defer src="./assets/index-DhYBatNo.js?v=2.2"></script>',
  '<script type="module" crossorigin src="./assets/index-DhYBatNo.js?v=2.2"></script>',
);

mkdirSync(outputRoot, { recursive: true });
writeFileSync(join(outputRoot, "index.html"), html);
