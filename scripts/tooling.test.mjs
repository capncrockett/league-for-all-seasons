import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runChecks, verificationPlan } from './verify.mjs';

const scriptDirectory = fileURLToPath(new URL('./', import.meta.url));
const fixtures = [];

function fixtureRepository() {
  const root = mkdtempSync(path.join(tmpdir(), 'lfas-tooling-'));
  fixtures.push(root);
  mkdirSync(path.join(root, 'scripts'));
  for (const file of ['check-docs.mjs', 'check-repo.mjs', 'repository-files.mjs', 'doctor.mjs']) {
    copyFileSync(path.join(scriptDirectory, file), path.join(root, 'scripts', file));
  }
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({
      name: 'fixture',
      version: '2.4.1',
      engines: { node: '26.x' },
    }),
  );
  writeFileSync(
    path.join(root, 'package-lock.json'),
    JSON.stringify({
      name: 'fixture',
      version: '2.4.1',
      packages: { '': { name: 'fixture', version: '2.4.1' } },
    }),
  );
  return root;
}

function run(root, script, args = []) {
  return spawnSync(process.execPath, [path.join(root, 'scripts', script), ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

afterEach(() => {
  for (const root of fixtures.splice(0)) {
    assert.equal(path.dirname(root), path.resolve(tmpdir()));
    assert.ok(path.basename(root).startsWith('lfas-tooling-'));
    rmSync(root, { recursive: true, force: true });
  }
});

test('documentation checks find broken links in unstaged new files', () => {
  const root = fixtureRepository();
  writeFileSync(path.join(root, 'new-guide.md'), '# New guide\n[Missing](missing.md)\n');
  const result = run(root, 'check-docs.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /new-guide\.md:2: missing internal target missing\.md/);
});

test('documentation checks handle deleted tracked files and ignore generated artifacts', () => {
  const root = fixtureRepository();
  writeFileSync(path.join(root, 'deleted.md'), '# Old guide');
  execFileSync('git', ['add', 'deleted.md'], { cwd: root });
  rmSync(path.join(root, 'deleted.md'));
  writeFileSync(path.join(root, '.gitignore'), 'generated/\n');
  mkdirSync(path.join(root, 'generated'));
  writeFileSync(path.join(root, 'generated/broken.md'), '[Ignore](missing.md)');
  writeFileSync(path.join(root, 'guide.md'), '# Guide\n## Safe section\n');
  writeFileSync(path.join(root, 'new.md'), '[Valid](guide.md#safe-section)\n');
  const result = run(root, 'check-docs.mjs');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 files, 1 internal links/);
});

test('documentation checks report malformed links without crashing', () => {
  const root = fixtureRepository();
  writeFileSync(path.join(root, 'bad.md'), '[Malformed](%not-a-path.md)\n[Missing](other.md)');
  const result = run(root, 'check-docs.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /invalid URL encoding/);
  assert.match(result.stderr, /missing internal target other\.md/);
});

test('repository checks accept a consistent package and lockfile', () => {
  const result = run(fixtureRepository(), 'check-repo.mjs');
  assert.equal(result.status, 0, result.stderr);
});

test('repository checks detect root version drift', () => {
  const root = fixtureRepository();
  writeFileSync(
    path.join(root, 'package-lock.json'),
    JSON.stringify({
      name: 'fixture',
      version: '2.4.1',
      packages: { '': { name: 'fixture', version: '2.4.0' } },
    }),
  );
  const result = run(root, 'check-repo.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /both root versions must match/);
});

test('repository checks skip the version rule until the root version is set', () => {
  const root = fixtureRepository();
  writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'fixture' }));
  writeFileSync(
    path.join(root, 'package-lock.json'),
    JSON.stringify({ name: 'fixture', packages: { '': { name: 'fixture' } } }),
  );
  const result = run(root, 'check-repo.mjs');
  assert.equal(result.status, 0, result.stderr);
});

test('repository checks catch workspace dependencies the lockfile has not recorded', () => {
  const root = fixtureRepository();
  mkdirSync(path.join(root, 'app'));
  writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({ name: 'fixture', version: '2.4.1', workspaces: ['app'] }),
  );
  writeFileSync(
    path.join(root, 'app', 'package.json'),
    JSON.stringify({ name: 'app', dependencies: { react: '^19.0.0' } }),
  );
  writeFileSync(
    path.join(root, 'package-lock.json'),
    JSON.stringify({
      name: 'fixture',
      version: '2.4.1',
      packages: {
        '': { name: 'fixture', version: '2.4.1' },
        app: { name: 'app', dependencies: { react: '^18.0.0', vite: '^8.0.0' } },
      },
    }),
  );
  const result = run(root, 'check-repo.mjs');
  assert.equal(result.status, 1);
  assert.match(
    result.stderr,
    /app dependencies\.react is \^18\.0\.0, package\.json says \^19\.0\.0/,
  );
  assert.match(result.stderr, /app dependencies\.vite is no longer in package\.json/);
});

test('documentation checks flag Grundle branding but allow grundle-ball references', () => {
  const root = fixtureRepository();
  writeFileSync(
    path.join(root, 'README.md'),
    'Ported from grundle-ball.\n\nWelcome to the Grundle Bowl.\n\nSlots like keeper_m1 stay.\n',
  );
  execFileSync('git', ['add', 'README.md'], { cwd: root });
  const result = run(root, 'check-docs.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /README\.md:3/);
  assert.doesNotMatch(result.stderr, /README\.md:1:/);
});

test('verification checks formatting only once a format script exists', () => {
  const names = (scripts) => verificationPlan(['--quick'], scripts).map(([name]) => name);
  assert.ok(!names({}).includes('Formatting'));
  assert.ok(names({ format: 'prettier --check .' }).includes('Formatting'));
});

test('verification stops after a failed command and does not report a pass', async () => {
  const executed = [];
  const messages = [];
  const status = await runChecks(
    [
      ['First', ['first']],
      ['Failing', ['fail']],
      ['Never run', ['last']],
    ],
    (args) => {
      executed.push(args[0]);
      return { status: args[0] === 'fail' ? 2 : 0 };
    },
    (message) => messages.push(message),
  );
  assert.equal(status, 1);
  assert.deepEqual(executed, ['first', 'fail']);
  assert.ok(messages.some((message) => message.includes('FAILED: Failing')));
  assert.ok(messages.every((message) => !message.includes('PASS:')));
});

test('verification treats a terminated subprocess as a failure', async () => {
  assert.equal(
    await runChecks(
      [['Stopped', []]],
      () => ({ status: null, signal: 'SIGTERM' }),
      () => {},
    ),
    1,
  );
});

test('verification rejects misspelled or contradictory options', () => {
  assert.throws(() => verificationPlan(['--quik'], {}), /Unknown option/);
  assert.throws(() => verificationPlan(['--quick', '--e2e'], {}), /cannot be combined/);
});

test('doctor reports missing dependencies as structured failures', () => {
  const root = fixtureRepository();
  const result = run(root, 'doctor.mjs', ['--json']);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.ok(report.checks.some((check) => check.name === 'vite' && check.status === 'fail'));
  assert.ok(report.checks.some((check) => check.detail.includes('npm ci')));
});
