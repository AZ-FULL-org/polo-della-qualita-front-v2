"use strict";

// Issuer validation is independent of the address used to fetch discovery.
async function discoverKeycloak({ issuer, discoveryUrl, allowHttp = false, fetchImpl = fetch }) {
  const permitted = (url) => url.protocol === 'https:' || (allowHttp && url.protocol === 'http:');
  const canonical = new URL(issuer);
  const discovery = new URL(discoveryUrl);
  if (!permitted(canonical) || !permitted(discovery) || canonical.username || canonical.password || discovery.username || discovery.password) throw new Error('Invalid OIDC URL');
  const response = await fetchImpl(discovery, { redirect: 'error', signal: AbortSignal.timeout(5000), cache: 'no-store' });
  if (!response.ok) throw new Error('OIDC discovery failed');
  const data = await response.json();
  if (!data || data.issuer !== issuer) throw new Error('OIDC issuer mismatch');
  for (const key of ['authorization_endpoint', 'token_endpoint', 'userinfo_endpoint', 'jwks_uri', 'end_session_endpoint']) {
    if (typeof data[key] !== 'string') throw new Error(`Missing OIDC endpoint: ${key}`);
    const endpoint = new URL(data[key]);
    const browser = key === 'authorization_endpoint' || key === 'end_session_endpoint';
    if (endpoint.origin !== (browser ? canonical : discovery).origin) throw new Error('Unexpected OIDC origin');
    if (!permitted(endpoint) || endpoint.username || endpoint.password) throw new Error(`Invalid OIDC endpoint: ${key}`);
  }
  return data;
}
module.exports = { discoverKeycloak };
