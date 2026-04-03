import { copyFile, mkdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = dirname(fileURLToPath(import.meta.url));
const projectDir = join(rootDir, "..");
const sourceFile = join(
  projectDir,
  "node_modules",
  "@mlightcad",
  "libredwg-web",
  "wasm",
  "libredwg-web.wasm",
);
const publicDir = join(projectDir, "public");
const targetFiles = [
  join(publicDir, "libredwg-web.wasm"),
  join(publicDir, "libredwg.wasm"),
];

try {
  await stat(sourceFile);
  await mkdir(publicDir, { recursive: true });
  await Promise.all(targetFiles.map((targetFile) => copyFile(sourceFile, targetFile)));
  console.log("Copied libredwg-web.wasm to public/");
} catch (error) {
  console.warn("Skipped libredwg.wasm copy:", error instanceof Error ? error.message : error);
}
