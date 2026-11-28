import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repositoryFiles } from './repository-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const errors = [];

try {
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const lockfile = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  // The root version is the release number (docs/versioning.md) once it is set.
  if (manifest.version !== undefined) {
    if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
      errors.push('package.json: version must be MAJOR.MINOR.PATCH.');
    }
    if (
      lockfile.version !== manifest.version ||
      lockfile.packages?.['']?.version !== manifest.version
    ) {
      errors.push('package-lock.json: both root versions must match package.json.');
    }
  }
  if (lockfile.name !== manifest.name || lockfile.packages?.['']?.name !== manifest.name) {
    errors.push('package-lock.json: both root names must match package.json.');
  }
  // Every workspace's dependencies must be what the lockfile recorded, or
  // npm ci fails in CI and on Vercel.
  for (const workspace of manifest.workspaces ?? []) {
    const workspaceManifest = JSON.parse(
      readFileSync(path.join(root, workspace, 'package.json'), 'utf8'),
    );
    const locked = lockfile.packages?.[workspace];
    if (!locked) {
      errors.push(`package-lock.json: missing workspace ${workspace}. Run npm install.`);
      continue;
    }
    for (const field of ['dependencies', 'devDependencies']) {
      const declared = workspaceManifest[field] ?? {};
      const recorded = locked[field] ?? {};
      for (const [name, range] of Object.entries(declared)) {
        if (recorded[name] !== range) {
          errors.push(
            `package-lock.json: ${workspace} ${field}.${name} is ${String(recorded[name])}, package.json says ${range}. Run npm install.`,
          );
        }
      }
      for (const name of Object.keys(recorded)) {
        if (!(name in declared)) {
          errors.push(
            `package-lock.json: ${workspace} ${field}.${name} is no longer in package.json. Run npm install.`,
          );
        }
      }
    }
  }
} catch (error) {
  errors.push(`Cannot validate root package files: ${error.message}`);
}

const checked = repositoryFiles(root).length;

if (errors.length) {
  console.error(`Repository checks failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    `Repository checks passed: ${checked} tracked files; package.json and package-lock.json agree.`,
  );
}
