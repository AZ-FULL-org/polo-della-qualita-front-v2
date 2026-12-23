const { execFileSync } = require('node:child_process');
const { appendFileSync } = require('node:fs');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const shared = path => path.startsWith('packages/') || (!path.includes('/') && (/\.(json|ya?ml)$/.test(path) || path === '.npmrc' || path === '.dockerignore'));
const relevant = (path, app) => shared(path) || path.startsWith(`apps/${app}/`) || path === `apps/${app === 'web' ? 'api-be' : 'web'}/package.json`;

function baseline(image, repository, candidate) {
  if (!image?.startsWith(`${repository}:`)) throw new Error(`Unexpected image: ${image || '(missing)'}`);
  const tag = image.slice(repository.length + 1);
  if (!/^[0-9a-f]{7,40}$/.test(tag)) throw new Error(`Invalid promoted commit tag: ${tag}`);
  let sha;
  try { sha = git('rev-parse', '--verify', `${tag}^{commit}`); } catch { throw new Error(`Promoted commit unavailable or ambiguous: ${tag}`); }
  try { execFileSync('git', ['merge-base', '--is-ancestor', sha, candidate], { stdio: 'ignore' }); }
  catch { throw new Error(`Promoted commit ${sha} is not an ancestor of candidate ${candidate}`); }
  return sha;
}
function changed(base, candidate, app) {
  const paths = execFileSync('git', ['diff', '--name-only', '-z', base, candidate, '--'], { encoding: 'utf8' }).split('\0');
  return paths.some(path => relevant(path, app));
}
try {
  const { EVENT_NAME, MANUAL_SELECTION, CANDIDATE_SHA, WEB_IMAGE, API_IMAGE, GITHUB_OUTPUT } = process.env;
  let web, api;
  if (EVENT_NAME === 'workflow_dispatch') {
    if (!['both', 'web', 'api-be'].includes(MANUAL_SELECTION)) throw new Error(`Invalid manual selection: ${MANUAL_SELECTION}`);
    web = MANUAL_SELECTION !== 'api-be'; api = MANUAL_SELECTION !== 'web';
  } else if (EVENT_NAME === 'push') {
    if (!/^[0-9a-f]{40}$/.test(CANDIDATE_SHA || '')) throw new Error('Invalid candidate SHA');
    git('cat-file', '-e', `${CANDIDATE_SHA}^{commit}`);
    const webBase = baseline(WEB_IMAGE, 'ghcr.io/az-full-org/polo-della-qualita-front-v2', CANDIDATE_SHA);
    const apiBase = baseline(API_IMAGE, 'ghcr.io/az-full-org/polo-della-qualita-api-be', CANDIDATE_SHA);
    console.log(`Promoted baselines: web=${webBase} api_be=${apiBase}; candidate=${CANDIDATE_SHA}`);
    web = changed(webBase, CANDIDATE_SHA, 'web'); api = changed(apiBase, CANDIDATE_SHA, 'api-be');
  } else throw new Error(`Unsupported event: ${EVENT_NAME}`);
  console.log(`Change outputs: web=${web} api_be=${api}`);
  if (!GITHUB_OUTPUT) throw new Error('GITHUB_OUTPUT is required');
  appendFileSync(GITHUB_OUTPUT, `web=${web}\napi_be=${api}\n`);
} catch (error) { console.error(`Change detection failed: ${error.message}`); process.exitCode = 1; }
