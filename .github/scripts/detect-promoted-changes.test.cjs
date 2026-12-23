const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const script = path.join(__dirname, 'detect-promoted-changes.cjs');
const webRepo = 'ghcr.io/az-full-org/polo-della-qualita-front-v2';
const apiRepo = 'ghcr.io/az-full-org/polo-della-qualita-api-be';

test('detects changes from each independently promoted commit', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'polo-detect-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (file, value) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), value);
    git('add', '.'); git('commit', '-m', file); return git('rev-parse', 'HEAD');
  };
  const run = (web, api, candidate, extra = {}) => {
    const output = path.join(dir, '.git', 'test-output'); writeFileSync(output, '');
    const result = spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8', env: { ...process.env, EVENT_NAME: 'push', CANDIDATE_SHA: candidate, WEB_IMAGE: `${webRepo}:${web}`, API_IMAGE: `${apiRepo}:${api}`, GITHUB_OUTPUT: output, ...extra } });
    return { status: result.status, stderr: result.stderr, output: readFileSync(output, 'utf8') };
  };
  try {
    git('init'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Test');
    const base = commit('README.md', 'base');
    const frontend = commit('apps/web/page.tsx', 'one');
    assert.match(run(base, base, frontend).output, /web=true\napi_be=false/);
    const backend = commit('apps/api-be/main.ts', 'one');
    assert.match(run(frontend, frontend, backend).output, /web=false\napi_be=true/);
    assert.match(run(base, base, backend).output, /web=true\napi_be=true/);
    assert.match(run(backend, backend, backend).output, /web=false\napi_be=false/);
    const shared = commit('packages/shared/index.ts', 'shared');
    assert.match(run(backend, backend, shared).output, /web=true\napi_be=true/);
    const docs = commit('docs/guide.md', 'docs');
    assert.match(run(shared, shared, docs).output, /web=false\napi_be=false/);
    // Both failed builds and missed promotions leave one or both baselines behind.
    assert.match(run(base, backend, docs).output, /web=true\napi_be=true/);
    assert.match(run(shared, base, docs).output, /web=false\napi_be=true/);
    for (const [selection, expected] of [['web', 'web=true\napi_be=false'], ['api-be', 'web=false\napi_be=true'], ['both', 'web=true\napi_be=true']]) {
      assert.match(run('', '', docs, { EVENT_NAME: 'workflow_dispatch', MANUAL_SELECTION: selection }).output, new RegExp(expected));
    }
    assert.notEqual(run(docs, docs, base).status, 0);
    git('checkout', '--detach', base);
    const divergent = commit('different.txt', 'branch');
    assert.notEqual(run(divergent, base, docs).status, 0);
    assert.notEqual(run('deadbee', base, docs).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
