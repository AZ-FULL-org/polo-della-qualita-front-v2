import { CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Headers, Injectable, Module, NotFoundException, Req, SetMetadata, UnauthorizedException } from "@nestjs/common";
import { APP_GUARD, Reflector } from "@nestjs/core";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

export const Public = () => SetMetadata("public", true);
export const RequireRoles = (...roles: string[]) => SetMetadata("requiredRoles", roles);
export const RequireClientRoles = (...roles: string[]) => SetMetadata("requiredClientRoles", roles);
export const RequireOrganization = () => SetMetadata("organizationRequired", true);
export function derivePermissions(clientRoles: string[]): string[] {
  return clientRoles.includes("area-riservata") ? ["area-riservata"] : [];
}

@Injectable()
export class AuthorizationGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(context: ExecutionContext): boolean {
    if (this.reflector.getAllAndOverride<boolean>("public", [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<{ principal?: JWTPayload; headers: Record<string, string | undefined> }>();
    const principal = request.principal;
    if (!principal?.sub) throw new UnauthorizedException();
    const required = this.reflector.getAllAndOverride<string[]>("requiredRoles", [context.getHandler(), context.getClass()]) ?? [];
    const access = principal.resource_access as Record<string, { roles?: unknown }> | undefined;
    const clientRoles = Array.isArray(access?.[process.env.KEYCLOAK_CLIENT_ID ?? "polo-api"]?.roles)
      ? access?.[process.env.KEYCLOAK_CLIENT_ID ?? "polo-api"]?.roles as unknown[] : [];
    const realmAccess = principal.realm_access as { roles?: unknown } | undefined;
    const roles = Array.isArray(realmAccess?.roles) ? realmAccess.roles : [];
    if (!required.every(role => roles.includes(role))) throw new ForbiddenException();
    const requiredClient = this.reflector.getAllAndOverride<string[]>("requiredClientRoles", [context.getHandler(), context.getClass()]) ?? [];
    if (!requiredClient.every(role => clientRoles.includes(role))) throw new ForbiddenException();
    if (this.reflector.getAllAndOverride<boolean>("organizationRequired", [context.getHandler(), context.getClass()])) {
      const id = request.headers["x-organization-id"];
      const claim = principal.organization;
      const memberships = claim && typeof claim === "object" && !Array.isArray(claim) ? Object.values(claim) : [];
      if (!id || !memberships.some(value => value && typeof value === "object" && !Array.isArray(value) && value.id === id)) throw new ForbiddenException();
    }
    return true;
  }
}

@Injectable()
export class AuthenticationGuard implements CanActivate {
  private readonly discoveryUrl?: URL;
  private readonly issuer?: string;
  private readonly audience?: string;
  private discovery?: Promise<ReturnType<typeof createRemoteJWKSet>>;
  constructor(private readonly reflector: Reflector) {
    const enabled = process.env.AUTH_ENABLED ?? "false";
    if (enabled !== "true" && enabled !== "false") throw new Error("AUTH_ENABLED must be true or false");
    if (enabled === "true") {
      const issuer = process.env.KEYCLOAK_ISSUER;
      const audience = process.env.KEYCLOAK_AUDIENCE;
      if (!issuer || !audience) throw new Error("KEYCLOAK_ISSUER and KEYCLOAK_AUDIENCE are required");
      const url = new URL(issuer);
      const discovery = new URL(process.env.KEYCLOAK_DISCOVERY_URL ||
        issuer.replace(/\/$/, "") + "/.well-known/openid-configuration");
      for (const address of [url, discovery]) {
        const http = process.env.KEYCLOAK_ALLOW_INSECURE_HTTP === "true" && address.protocol === "http:";
        if (address.username || address.password || (!http && address.protocol !== "https:")) {
          throw new Error("Invalid Keycloak URL");
        }
      }
      this.issuer = issuer;
      this.audience = audience;
      this.discoveryUrl = discovery;
    }
  }

  private async loadKeys(discovery: URL) {
    const response = await fetch(discovery, { redirect: "error", signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error("Discovery failed");
    const metadata = await response.json();
    if (metadata?.issuer !== this.issuer || typeof metadata.jwks_uri !== "string") {
      throw new Error("Invalid discovery metadata");
    }
    const endpoint = new URL(metadata.jwks_uri);
    if (endpoint.origin !== discovery.origin || endpoint.username || endpoint.password) {
      throw new Error("Invalid JWKS URL");
    }
    return createRemoteJWKSet(endpoint, {
      timeoutDuration: 5000, cooldownDuration: 30000, cacheMaxAge: 600000,
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>("public", [context.getHandler(), context.getClass()])) return true;
    if (!this.discoveryUrl || !this.issuer || !this.audience) throw new UnauthorizedException();
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string }; principal?: JWTPayload }>();
    const match = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "");
    if (!match) throw new UnauthorizedException();
    try {
      this.discovery ??= this.loadKeys(this.discoveryUrl).catch(error => {
        this.discovery = undefined;
        throw error;
      });
      const jwks = await this.discovery;
      const { payload } = await jwtVerify(match[1], jwks, { issuer: this.issuer, audience: this.audience, algorithms: ["RS256"], requiredClaims: ["exp", "sub"] });
      request.principal = payload;
      return true;
    } catch { throw new UnauthorizedException(); }
  }
}

@Controller("auth")
class AuthController {
  private principal(request: { principal?: JWTPayload }) {
    const payload = request.principal;
    if (!payload?.sub) throw new UnauthorizedException();
    const claim = payload.organization;
    const organizations: Array<{ id: string; alias: string }> = [];
    if (claim && typeof claim === "object" && !Array.isArray(claim)) {
      for (const [alias, value] of Object.entries(claim)) {
        if (value && typeof value === "object" && !Array.isArray(value) && typeof value.id === "string" && value.id) organizations.push({ id: value.id, alias });
      }
    }
    const access = payload.resource_access as Record<string, { roles?: unknown }> | undefined;
    const roles = Array.isArray(access?.[process.env.KEYCLOAK_AUDIENCE ?? "polo-api"]?.roles)
      ? (access?.[process.env.KEYCLOAK_AUDIENCE ?? "polo-api"]?.roles as unknown[]).filter((role): role is string => typeof role === "string") : [];
    const groups = Array.isArray(payload.groups) ? payload.groups.filter((group): group is string => typeof group === "string") : [];
    return { subject: payload.sub, displayName: typeof payload.name === "string" ? payload.name : null, email: typeof payload.email === "string" ? payload.email : null, organizations, groups, clientRoles: roles, roles, permissions: derivePermissions(roles) };
  }
  @Get("me") me(@Req() request: { principal?: JWTPayload }) { return this.principal(request); }
  @RequireOrganization()
  @Get("organization-context") organization(@Req() request: { principal?: JWTPayload }, @Headers("x-organization-id") organizationId?: string) {
    if (process.env.AUTH_DIAGNOSTICS_ENABLED !== "true") throw new NotFoundException();
    const principal = this.principal(request);
    if (!organizationId) throw new ForbiddenException();
    const organization = principal.organizations.find(item => item.id === organizationId);
    if (!organization) throw new ForbiddenException();
    return { organization, subject: principal.subject };
  }
}

@Module({ controllers: [AuthController], providers: [{ provide: APP_GUARD, useClass: AuthenticationGuard }, { provide: APP_GUARD, useClass: AuthorizationGuard }] })
export class AuthModule {}
