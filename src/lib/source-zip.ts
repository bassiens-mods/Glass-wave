import { execSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

export const ZIP_PATH = "/tmp/pulsebot.zip";

// Anything that must never end up in a source archive.
const EXCLUDES = [
  "node_modules/*",
  ".next/*",
  ".git/*",
  ".env",
  ".env.local",
  "*.log",
  "*.tsbuildinfo",
  "next-env.d.ts",
  "public/pulsebot.zip",
  "drizzle/meta/*",
  ".DS_Store",
  "dist/*",
];

function projectRoot(): string {
  // In production the server runs from the project root.
  return process.cwd();
}

function isUsable(path: string): boolean {
  try {
    const stat = statSync(path);
    return stat.isFile() && stat.size > 50_000; // a real bundle is ~170KB
  } catch {
    return false;
  }
}

/**
 * Ensures a fresh source zip exists, generating it on demand.
 * This makes the download endpoint self-healing: /tmp is wiped on every
 * sandbox restart, so we rebuild instead of returning 404.
 */
export function ensureSourceZip(): { path: string; size: number; regenerated: boolean } {
  if (isUsable(ZIP_PATH)) {
    return { path: ZIP_PATH, size: statSync(ZIP_PATH).size, regenerated: false };
  }

  const root = projectRoot();
  const excludeFlags = EXCLUDES.map((pattern) => `-x "${pattern}"`).join(" ");

  execSync(`zip -r "${ZIP_PATH}" . ${excludeFlags} -q`, {
    cwd: root,
    stdio: "ignore",
    timeout: 60_000,
  });

  if (!isUsable(ZIP_PATH)) {
    throw new Error("Failed to generate source archive");
  }

  return { path: ZIP_PATH, size: statSync(ZIP_PATH).size, regenerated: true };
}

/** Human-readable summary of what the archive contains. */
export function zipManifest(): { included: number; bytes: number } {
  const root = projectRoot();
  let included = 0;
  let bytes = 0;
  try {
    const out = execSync(
      `unzip -l "${ZIP_PATH}" | tail -1`,
      { cwd: root, encoding: "utf8", timeout: 20_000 }
    );
    // Line format: "   487701                     62 files"
    //               ^ bytes                        ^ file count
    const countMatch = out.trim().match(/(\d+)\s+files?$/);
    const byteMatch = out.trim().match(/^\s*(\d+)/);
    if (countMatch) {
      included = Number(countMatch[1].replace(/,/g, ""));
    }
    if (byteMatch) {
      bytes = Number(byteMatch[1].replace(/,/g, ""));
    }
  } catch {
    // non-fatal
  }
  return { included, bytes };
}

export function zipExists(): boolean {
  return existsSync(join(ZIP_PATH));
}
