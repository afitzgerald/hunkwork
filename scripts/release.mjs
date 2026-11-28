import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const repository = "afitzgerald/hunkwork";
const manifest = "rust/Cargo.toml";
const webManifest = "web/package.json";
const args = process.argv.slice(2);
const dryRun = args.length === 1 && args[0] === "--dry-run";
const bumpPatch = args.length === 1 && args[0] === "--bump-patch";

function run(command, args) {
  execFileSync(command, args, { cwd: root, stdio: "inherit" });
}

function read(command, args) {
  return execFileSync(command, args, { cwd: root, encoding: "utf8" }).trim();
}

function packageVersion() {
  const cargo = JSON.parse(read("cargo", [
    "metadata", "--no-deps", "--format-version=1", "--manifest-path", manifest,
  ]));
  const rust = cargo.packages.find(pkg => pkg.name === "hunkwork");
  const web = JSON.parse(readFileSync(join(root, webManifest), "utf8"));
  if (!rust || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(web.version) || rust.version !== web.version) {
    throw new Error(`Set matching release versions in ${manifest} and ${webManifest}.`);
  }
  return web.version;
}

function bumpPatchVersion(version) {
  const match = version.match(/^(\d+\.\d+\.)(\d+)$/);
  if (!match) throw new Error("Automatic patch bumps require a version without a prerelease suffix.");
  if (read("git", ["status", "--porcelain", "--", manifest, webManifest])) {
    throw new Error("Commit or finish the existing manifest changes before bumping the patch version.");
  }
  const next = `${match[1]}${BigInt(match[2]) + 1n}`;
  const rustPath = join(root, manifest);
  const webPath = join(root, webManifest);
  const rust = readFileSync(rustPath, "utf8");
  const web = readFileSync(webPath, "utf8");
  const rustLine = `version = "${version}"`;
  const webLine = `"version": "${version}"`;
  if (!rust.includes(rustLine) || !web.includes(webLine)) {
    throw new Error("Could not locate the version lines in both manifests.");
  }

  writeFileSync(rustPath, rust.replace(rustLine, `version = "${next}"`));
  try {
    writeFileSync(webPath, web.replace(webLine, `"version": "${next}"`));
  } catch (error) {
    writeFileSync(rustPath, rust);
    throw error;
  }
  console.log(`Prepared v${next}. Commit and push both manifests, then run node scripts/release.mjs.`);
}

function releaseTarget() {
  if (read("git", ["status", "--porcelain"])) {
    throw new Error("Commit your changes before releasing. Use --dry-run to check a working tree.");
  }
  const head = read("git", ["rev-parse", "HEAD"]);
  const main = read("gh", ["api", `repos/${repository}/git/ref/heads/main`, "--jq", ".object.sha"]);
  if (head !== main) throw new Error(`Release from a checkout that matches ${repository}:main.`);
  return head;
}

function tagRelease(tag, head) {
  const ref = `refs/tags/${tag}`;
  const matches = JSON.parse(read("gh", ["api", `repos/${repository}/git/matching-refs/tags/${tag}`]));
  const existing = matches.find(match => match.ref === ref);
  if (existing) {
    if (existing.object.type !== "commit" || existing.object.sha !== head) {
      throw new Error(`${tag} already points to a different revision. Use --bump-patch to prepare the next release.`);
    }
    return;
  }
  run("gh", [
    "api", `repos/${repository}/git/refs`, "--method", "POST", "--silent",
    "-f", `ref=${ref}`, "-f", `sha=${head}`,
  ]);
}

function buildPackages(directory) {
  run("cargo", ["test", "--manifest-path", manifest, "--all-features"]);
  run("npm", ["--prefix", "web", "test"]);
  const cargoArgs = ["package", "--manifest-path", manifest, "--features", "cli"];
  if (dryRun) cargoArgs.push("--allow-dirty");
  run("cargo", cargoArgs);
  const [pack] = JSON.parse(read("npm", ["pack", "./web", "--pack-destination", directory, "--json"]));
  return join(directory, pack.filename);
}

function main() {
  if (args.length && !dryRun && !bumpPatch) {
    throw new Error("Usage: node scripts/release.mjs [--dry-run | --bump-patch]");
  }
  const version = packageVersion();
  if (bumpPatch) return bumpPatchVersion(version);
  const tag = `v${version}`;
  const head = dryRun ? undefined : releaseTarget();
  const directory = mkdtempSync(join(tmpdir(), "hunkwork-release-"));
  try {
    const tarball = buildPackages(directory);
    if (dryRun) {
      console.log(`${tag} passed tests and both packaging checks. No GitHub changes made.`);
      return;
    }
    tagRelease(tag, head);
    run("gh", [
      "release", "create", tag, tarball, "--repo", repository,
      "--verify-tag", "--title", `Hunkwork ${tag}`, "--generate-notes",
    ]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  main();
} catch (error) {
  console.error(`Release failed: ${error.message}`);
  process.exitCode = 1;
}
