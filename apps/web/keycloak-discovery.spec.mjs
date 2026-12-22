import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverKeycloak } from './src/keycloak-discovery.cjs';
const issuer = 'http://localhost:18081/realms/polo';
const discoveryUrl = 'http://keycloak-service:8080/realms/polo/.well-known/openid-configuration';
const metadata = { issuer, authorization_endpoint: `${issuer}/auth`, end_session_endpoint: `${issuer}/logout`, token_endpoint: 'http://keycloak-service:8080/token', userinfo_endpoint: 'http://keycloak-service:8080/userinfo', jwks_uri: 'http://keycloak-service:8080/jwks' };
const fake = value => async () => ({ ok: true, json: async () => value });
test('accepts distinct internal discovery and exact external issuer', async () => {
  const result = await discoverKeycloak({ issuer, discoveryUrl, allowHttp: true, fetchImpl: fake(metadata) });
  assert.equal(result.issuer, issuer);
  assert.equal(result.token_endpoint, metadata.token_endpoint);
});
test('rejects issuer mismatch', async () => {
  await assert.rejects(discoverKeycloak({ issuer, discoveryUrl, allowHttp: true, fetchImpl: fake({ ...metadata, issuer: issuer + '/' }) }), /issuer mismatch/);
});
test('rejects HTTP without explicit opt in', async () => {
  await assert.rejects(discoverKeycloak({ issuer, discoveryUrl, fetchImpl: fake(metadata) }), /Invalid OIDC URL/);
});
test('rejects missing endpoint', async () => {
  await assert.rejects(discoverKeycloak({ issuer, discoveryUrl, allowHttp: true, fetchImpl: fake({ ...metadata, jwks_uri: undefined }) }), /Missing OIDC endpoint/);
});
