const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { UnauthorizedException } = require('@nestjs/common');
const { generateKeyPair, exportJWK, SignJWT } = require('jose');
const { AuthenticationGuard } = require('./dist/auth/auth.module');

let server, issuer, privateKey, otherKey, guard, calls = 0;
const env = { ...process.env };
const reflector = { getAllAndOverride: () => false };
function context(token) {
  const request = { headers: token ? { authorization: `Bearer ${token}` } : {} };
  return { request, getHandler: () => ({}), getClass: () => ({}), switchToHttp: () => ({ getRequest: () => request }) };
}
async function token(options = {}) {
  const now = Math.floor(Date.now() / 1000);
  const jwt = new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(options.issuer ?? issuer).setAudience(options.audience ?? 'polo-api')
    .setSubject('test-user').setIssuedAt(now).setExpirationTime(options.exp ?? now + 60);
  if (options.nbf) jwt.setNotBefore(options.nbf);
  return jwt.sign(options.key ?? privateKey);
}
before(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwk = { ...await exportJWK(pair.publicKey), kid: 'test-key', alg: 'RS256', use: 'sig' };
  server = http.createServer((req, res) => {
    if (req.url === '/realms/polo/.well-known/openid-configuration') {
      res.writeHead(200).end(JSON.stringify({ issuer, jwks_uri: issuer + '/protocol/openid-connect/certs' }));
      return;
    }
    calls++;
    if (req.url === '/missing-keys') {
      res.writeHead(200).end(JSON.stringify({ issuer, jwks_uri: issuer + '/missing' }));
      return;
    }
    if (req.url === '/discovery') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ issuer: 'http://localhost:18081/realms/polo', jwks_uri: `${issuer}/protocol/openid-connect/certs` })); return; }
    if (req.url === '/bad-discovery') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ issuer: 'http://wrong/realms/polo', jwks_uri: `${issuer}/protocol/openid-connect/certs` })); return; }
    if (req.url !== '/realms/polo/protocol/openid-connect/certs') { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  issuer = `http://127.0.0.1:${server.address().port}/realms/polo`;
  process.env.AUTH_ENABLED = 'true';
  process.env.KEYCLOAK_ISSUER = issuer;
  process.env.KEYCLOAK_AUDIENCE = 'polo-api';
  process.env.NODE_ENV = 'test';
  delete process.env.KEYCLOAK_DISCOVERY_URL;
  process.env.KEYCLOAK_ALLOW_INSECURE_HTTP = 'true';
  guard = new AuthenticationGuard(reflector);
});
after(async () => {
  await new Promise(resolve => server.close(resolve));
  for (const key of ['AUTH_ENABLED', 'KEYCLOAK_ISSUER', 'KEYCLOAK_AUDIENCE', 'NODE_ENV','KEYCLOAK_ALLOW_INSECURE_HTTP','KEYCLOAK_DISCOVERY_URL']) {
    if (env[key] === undefined) delete process.env[key]; else process.env[key] = env[key];
  }
});
test('valid JWT is accepted and remote key is cached', async () => {
  const ctx = context(await token());
  assert.equal(await guard.canActivate(ctx), true);
  assert.equal(ctx.request.principal.sub, 'test-user');
  assert.equal(await guard.canActivate(context(await token())), true);
  assert.equal(calls, 1);
});
test('missing token is rejected', async () => assert.rejects(guard.canActivate(context()), UnauthorizedException));
test('expired token is rejected', async () => assert.rejects(guard.canActivate(context(await token({ exp: Math.floor(Date.now()/1000)-10 }))), UnauthorizedException));
test('token not yet valid is rejected', async () => assert.rejects(guard.canActivate(context(await token({ nbf: Math.floor(Date.now()/1000)+60 }))), UnauthorizedException));
test('public routes remain accessible when auth is disabled', async () => {
  process.env.AUTH_ENABLED = 'false';
  const publicGuard = new AuthenticationGuard({ getAllAndOverride: () => true });
  assert.equal(await publicGuard.canActivate(context()), true);
  process.env.AUTH_ENABLED = 'true';
});
test('wrong issuer is rejected', async () => assert.rejects(guard.canActivate(context(await token({ issuer: issuer + '-wrong' }))), UnauthorizedException));
test('wrong audience is rejected', async () => assert.rejects(guard.canActivate(context(await token({ audience: 'other' }))), UnauthorizedException));
test('invalid signature is rejected', async () => assert.rejects(guard.canActivate(context(await token({ key: otherKey }))), UnauthorizedException));
test('disabled authentication does not allow protected routes', async () => {
  process.env.AUTH_ENABLED = 'false';
  const disabled = new AuthenticationGuard(reflector);
  await assert.rejects(disabled.canActivate(context(await token())), UnauthorizedException);
  process.env.AUTH_ENABLED = 'true';
});
test('JWKS errors reject the request', async () => {
  process.env.KEYCLOAK_DISCOVERY_URL = new URL('/missing-keys', issuer).href;
  const failing = new AuthenticationGuard(reflector);
  await assert.rejects(failing.canActivate(context(await token())), UnauthorizedException);
  delete process.env.KEYCLOAK_DISCOVERY_URL;
});

test('internal discovery validates canonical issuer and uses internal JWKS', async () => {
  const canonical = 'http://localhost:18081/realms/polo';
  process.env.KEYCLOAK_ISSUER = canonical;
  process.env.KEYCLOAK_DISCOVERY_URL = issuer.replace('/realms/polo', '/discovery');
  process.env.KEYCLOAK_ALLOW_INSECURE_HTTP = 'true';
  const discovered = new AuthenticationGuard(reflector);
  assert.equal(await discovered.canActivate(context(await token({ issuer: canonical }))), true);
  await assert.rejects(discovered.canActivate(context(await token({ issuer }))), UnauthorizedException);
  process.env.KEYCLOAK_DISCOVERY_URL = issuer.replace('/realms/polo', '/bad-discovery');
  const bad = new AuthenticationGuard(reflector);
  await assert.rejects(bad.canActivate(context(await token({ issuer: canonical }))), UnauthorizedException);
  delete process.env.KEYCLOAK_DISCOVERY_URL;
  delete process.env.KEYCLOAK_ALLOW_INSECURE_HTTP;
  process.env.KEYCLOAK_ISSUER = issuer;
});
