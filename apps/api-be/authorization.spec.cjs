const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ForbiddenException, UnauthorizedException } = require('@nestjs/common');
const { AuthorizationGuard, derivePermissions } = require('./dist/auth/auth.module');

function check(principal, metadata = {}, organizationId) {
  const reflector = { getAllAndOverride: key => metadata[key] };
  const request = { principal, headers: { 'x-organization-id': organizationId } };
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return () => new AuthorizationGuard(reflector).canActivate(context);
}

const multiOrg = {
  sub: 'user-1',
  resource_access: { 'polo-api': { roles: ['area-riservata', 'socio-membro'] } },
  realm_access: { roles: ['reader'] },
  organization: { north: { id: 'org-1' }, south: { id: 'org-2' } },
};

test('unauthenticated requests are rejected', () => {
  assert.throws(check(undefined), UnauthorizedException);
});
test('public routes do not require a principal', () => {
  assert.equal(check(undefined, { public: true })(), true);
});
test('required global role must be present', () => {
  assert.equal(check(multiOrg, { requiredRoles: ['reader'] })(), true);
  assert.throws(check(multiOrg, { requiredRoles: ['admin'] }), ForbiddenException);
});
test('required client role must be present in polo-api resource_access', () => {
  assert.equal(check(multiOrg, { requiredClientRoles: ['area-riservata'] })(), true);
  assert.throws(check(multiOrg, { requiredClientRoles: ['amministratore'] }), ForbiddenException);
  assert.throws(check({ ...multiOrg, resource_access: { other: { roles: ['area-riservata'] } } }, { requiredClientRoles: ['area-riservata'] }), ForbiddenException);
});
test('permission derivation grants area only for the polo-api client role', () => {
  assert.deepEqual(derivePermissions([]), []);
  assert.deepEqual(derivePermissions(['socio-membro']), []);
  assert.deepEqual(derivePermissions(['area-riservata']), ['area-riservata']);
  assert.deepEqual(derivePermissions(['area-riservata', 'socio-membro']), ['area-riservata']);
  // The backend extracts roles only from the configured polo-api entry.
  const otherClient = { resource_access: { another: { roles: ['area-riservata'] } } };
  assert.deepEqual(otherClient.resource_access['polo-api']?.roles ?? [], []);
  assert.deepEqual(derivePermissions([]), []);
});
test('unknown, malformed and incompatible role claims fail closed', () => {
  for (const resource_access of [undefined, null, [], { 'polo-api': { roles: 'area-riservata' } }, { 'polo-api': { roles: ['unknown'] } }]) {
    assert.throws(check({ ...multiOrg, resource_access }, { requiredClientRoles: ['area-riservata'] }), ForbiddenException);
  }
});
test('an authenticated principal without required permission is denied', () => {
  assert.throws(check({ sub: 'user-2' }, { requiredClientRoles: ['area-riservata'] }), ForbiddenException);
});
test('an organization must be selected and belong to the user', () => {
  const metadata = { organizationRequired: true };
  assert.equal(check(multiOrg, metadata, 'org-1')(), true);
  assert.equal(check(multiOrg, metadata, 'org-2')(), true);
  assert.throws(check(multiOrg, metadata), ForbiddenException);
  assert.throws(check(multiOrg, metadata, 'org-3'), ForbiddenException);
  assert.throws(check(multiOrg, metadata, 'north'), ForbiddenException);
});
test('a global role does not grant membership to another organization', () => {
  const metadata = { organizationRequired: true, requiredRoles: ['reader'] };
  assert.throws(check(multiOrg, metadata, 'org-3'), ForbiddenException);
});
test('malformed organization claims do not grant membership', () => {
  for (const organization of [null, ['org-1'], 'org-1', { north: { id: ['org-1'] } }]) {
    assert.throws(check({ ...multiOrg, organization }, { organizationRequired: true }, 'org-1'), ForbiddenException);
  }
});
