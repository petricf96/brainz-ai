import { createHmac } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import jwt from "jsonwebtoken";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import {
  REFRESH_SESSION_ROTATED_AUDIT_ACTION,
  REFRESH_TOKEN_REUSE_DETECTED_AUDIT_ACTION,
  USER_LOGGED_IN_AUDIT_ACTION,
  USER_LOGGED_OUT_AUDIT_ACTION,
  USER_REGISTERED_AUDIT_ACTION,
} from "../src/modules/identity-organization/application/authentication/authentication-audit-actions";
import {
  bearer,
  createTestApp,
  extractRefreshCookie,
  loginUser,
  registerUser,
  resetDatabase,
} from "./test-utils";

const ACCESS_TOKEN_SECRET = process.env.AUTH_ACCESS_TOKEN_SECRET!;
const TOKEN_ISSUER = process.env.AUTH_TOKEN_ISSUER!;
const TOKEN_AUDIENCE = process.env.AUTH_TOKEN_AUDIENCE!;
const REFRESH_TOKEN_PEPPER = process.env.AUTH_REFRESH_TOKEN_PEPPER!;
const REFRESH_COOKIE_NAME = "brainz_refresh_token";
const DEFAULT_PASSWORD = "password-12345";

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashRefreshToken(rawToken: string): string {
  return createHmac("sha256", REFRESH_TOKEN_PEPPER).update(rawToken).digest("hex");
}

function rawTokenFromCookie(cookie: string): string {
  const value = cookie.split("=").slice(1).join("=");
  return decodeURIComponent(value);
}

function signAccessToken(overrides: {
  sub?: string;
  sid?: string;
  type?: string | null;
  secret?: string;
  issuer?: string | null;
  audience?: string | null;
  expiresIn?: number | string;
} = {}): string {
  const payload: Record<string, unknown> = {};

  if (overrides.type !== null) {
    payload.type = overrides.type ?? "access";
  }

  if (overrides.sid !== undefined) {
    payload.sid = overrides.sid;
  }

  const signOptions: jwt.SignOptions = {
    algorithm: "HS256",
    subject: overrides.sub ?? "00000000-0000-4000-8000-000000000000",
    expiresIn: overrides.expiresIn ?? 900,
  };

  if (overrides.issuer !== null) {
    signOptions.issuer = overrides.issuer ?? TOKEN_ISSUER;
  }

  if (overrides.audience !== null) {
    signOptions.audience = overrides.audience ?? TOKEN_AUDIENCE;
  }

  return jwt.sign(payload, overrides.secret ?? ACCESS_TOKEN_SECRET, signOptions);
}

describe("Authentication (ADR-020) (e2e)", () => {
  let app: INestApplication<App>;
  let moduleFixture: TestingModule;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, moduleFixture } = await createTestApp());
    prisma = moduleFixture.get(PrismaService);
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await resetDatabase(prisma);
    await app.close();
  });

  describe("Registration", () => {
    it("returns 201 with an access token and user, and never returns a refresh token in the JSON body", async () => {
      const email = uniqueEmail("register");

      const response = await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({ email, password: DEFAULT_PASSWORD, displayName: "Register User" })
        .expect(201);

      expect(response.body).toMatchObject({
        accessToken: expect.any(String),
        accessTokenExpiresAt: expect.any(String),
        user: {
          id: expect.any(String),
          email,
          displayName: "Register User",
          createdAt: expect.any(String),
        },
      });
      expect(response.body.accessToken.length).toBeGreaterThan(0);
      expect(response.body).not.toHaveProperty("refreshToken");
      expect(response.body.user).not.toHaveProperty("password");
      expect(response.body.user).not.toHaveProperty("passwordHash");
      expect(JSON.stringify(response.body)).not.toContain("refreshToken");
    });

    it("sets an HttpOnly Set-Cookie header for the refresh token cookie", async () => {
      const email = uniqueEmail("cookie");

      const response = await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({ email, password: DEFAULT_PASSWORD, displayName: "Cookie User" })
        .expect(201);

      const setCookie = response.headers["set-cookie"];
      const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
      const refreshCookie = cookies.find((cookie) =>
        cookie?.startsWith(`${REFRESH_COOKIE_NAME}=`),
      );

      expect(refreshCookie).toBeDefined();
      expect(refreshCookie).toMatch(/HttpOnly/i);
      expect(refreshCookie).toMatch(/Path=\/api\/auth/i);
      expect(refreshCookie).toMatch(/SameSite=Lax/i);
    });

    it("normalizes email by trimming and lowercasing before persistence", async () => {
      const response = await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: "  MixedCase.Register@Example.COM  ",
          password: DEFAULT_PASSWORD,
          displayName: "Mixed Case",
        })
        .expect(201);

      expect(response.body.user.email).toBe("mixedcase.register@example.com");

      const stored = await prisma.user.findUnique({
        where: { email: "mixedcase.register@example.com" },
      });
      expect(stored).not.toBeNull();
    });

    it("stores an Argon2id password hash (not the raw password) and only a refresh token hash (never the raw token)", async () => {
      const email = uniqueEmail("hash");
      const session = await registerUser(app, { email, displayName: "Hash User" });

      const credential = await prisma.passwordCredential.findUnique({
        where: { userId: session.user.id },
      });
      expect(credential).not.toBeNull();
      expect(credential?.passwordHash).toMatch(/^\$argon2id\$/);
      expect(credential?.passwordHash).not.toBe(DEFAULT_PASSWORD);
      expect(credential?.passwordHash).not.toContain(DEFAULT_PASSWORD);

      const rawRefreshToken = rawTokenFromCookie(session.refreshCookie);
      const expectedHash = hashRefreshToken(rawRefreshToken);

      const sessions = await prisma.refreshSession.findMany({
        where: { userId: session.user.id },
      });
      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.tokenHash).toBe(expectedHash);
      expect(sessions[0]?.tokenHash).not.toBe(rawRefreshToken);

      const rawTokenLookup = await prisma.refreshSession.findFirst({
        where: { tokenHash: rawRefreshToken },
      });
      expect(rawTokenLookup).toBeNull();
    });

    it("creates exactly one refresh session for a new registration", async () => {
      const email = uniqueEmail("one-session");
      const session = await registerUser(app, { email, displayName: "One Session" });

      expect(
        await prisma.refreshSession.count({ where: { userId: session.user.id } }),
      ).toBe(1);
    });

    it("rejects duplicate normalized email with 409 EMAIL_ALREADY_REGISTERED", async () => {
      const email = uniqueEmail("duplicate");

      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({ email, password: DEFAULT_PASSWORD, displayName: "First" })
        .expect(201);

      const response = await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: `  ${email.toUpperCase()}  `,
          password: DEFAULT_PASSWORD,
          displayName: "Second",
        })
        .expect(409);

      expect(response.body).toMatchObject({
        code: "EMAIL_ALREADY_REGISTERED",
        message: "A user with this email already exists",
      });
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it("allows exactly one registration to succeed under a concurrent duplicate-email race", async () => {
      const email = uniqueEmail("concurrent");
      const payload = {
        email,
        password: DEFAULT_PASSWORD,
        displayName: "Concurrent User",
      };

      const [first, second] = await Promise.all([
        request(app.getHttpServer()).post("/api/auth/register").send(payload),
        request(app.getHttpServer()).post("/api/auth/register").send(payload),
      ]);

      const statuses = [first.status, second.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it("rejects invalid email format", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: "not-an-email",
          password: DEFAULT_PASSWORD,
          displayName: "Invalid Email",
        })
        .expect(400);
    });

    it("rejects a password shorter than the minimum length", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: uniqueEmail("short-pw"),
          password: "short1",
          displayName: "Short Password",
        })
        .expect(400);
    });

    it("rejects a password larger than the maximum size", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: uniqueEmail("long-pw"),
          password: "a".repeat(1_025),
          displayName: "Long Password",
        })
        .expect(400);
    });

    it("rejects a blank display name", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: uniqueEmail("blank-name"),
          password: DEFAULT_PASSWORD,
          displayName: "   ",
        })
        .expect(400);
    });

    it("rejects unknown request properties", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/register")
        .send({
          email: uniqueEmail("unknown-prop"),
          password: DEFAULT_PASSWORD,
          displayName: "Unknown Prop",
          actorUserId: "00000000-0000-4000-8000-000000000000",
        })
        .expect(400);
    });

    it("writes an identity.user-registered audit record without password or token secrets", async () => {
      const email = uniqueEmail("audit-register");
      const session = await registerUser(app, { email, displayName: "Audit Register" });
      const rawRefreshToken = rawTokenFromCookie(session.refreshCookie);

      const records = await prisma.auditRecord.findMany({
        where: {
          action: USER_REGISTERED_AUDIT_ACTION,
          resourceId: session.user.id,
        },
      });

      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actorType: "USER",
        actorId: session.user.id,
        resourceType: "user",
        resourceId: session.user.id,
        outcome: "SUCCESS",
      });

      expect(records[0]?.metadata).toEqual({
        authenticationMethod: "PASSWORD",
        sessionId: expect.any(String),
        familyId: expect.any(String),
      });

      const metadataJson = JSON.stringify(records[0]?.metadata ?? {});
      expect(metadataJson).not.toContain(DEFAULT_PASSWORD);
      expect(metadataJson).not.toContain(rawRefreshToken);
      expect(metadataJson).not.toMatch(/passwordHash/i);
    });
  });

  describe("Login", () => {
    it("logs in successfully with a valid password and returns 200", async () => {
      const email = uniqueEmail("login");
      await registerUser(app, { email, displayName: "Login User" });

      const response = await request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email, password: DEFAULT_PASSWORD })
        .expect(200);

      expect(response.body.user.email).toBe(email);
      expect(typeof response.body.accessToken).toBe("string");
    });

    it("logs in successfully using a non-normalized email", async () => {
      const email = uniqueEmail("login-normalize");
      await registerUser(app, { email, displayName: "Login Normalize" });

      const response = await request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email: `  ${email.toUpperCase()}  `, password: DEFAULT_PASSWORD })
        .expect(200);

      expect(response.body.user.email).toBe(email);
    });

    it("returns 401 INVALID_CREDENTIALS with the same public shape for a wrong password and for an unknown email", async () => {
      const email = uniqueEmail("bad-creds");
      await registerUser(app, { email, displayName: "Bad Creds" });

      const wrongPassword = await request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email, password: "wrong-password-123" })
        .expect(401);

      const unknownEmail = await request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email: uniqueEmail("does-not-exist"), password: DEFAULT_PASSWORD })
        .expect(401);

      expect(wrongPassword.body).toEqual({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });

    it("creates a new token family on login and never returns a refresh token in the body", async () => {
      const email = uniqueEmail("new-family");
      const registration = await registerUser(app, { email, displayName: "New Family" });

      const loginResponse = await request(app.getHttpServer())
        .post("/api/auth/login")
        .send({ email, password: DEFAULT_PASSWORD })
        .expect(200);

      expect(loginResponse.body).not.toHaveProperty("refreshToken");
      const setCookie = loginResponse.headers["set-cookie"];
      const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
      expect(cookies.some((cookie) => cookie?.startsWith(`${REFRESH_COOKIE_NAME}=`))).toBe(
        true,
      );

      const loginCookie = extractRefreshCookie(loginResponse.headers["set-cookie"]);
      const registrationSession = await prisma.refreshSession.findFirst({
        where: { tokenHash: hashRefreshToken(rawTokenFromCookie(registration.refreshCookie)) },
      });
      const loginSession = await prisma.refreshSession.findFirst({
        where: { tokenHash: hashRefreshToken(rawTokenFromCookie(loginCookie)) },
      });

      expect(registrationSession).not.toBeNull();
      expect(loginSession).not.toBeNull();
      expect(loginSession?.familyId).not.toBe(registrationSession?.familyId);

      expect(await prisma.refreshSession.count({ where: { userId: registration.user.id } })).toBe(
        2,
      );
    });

    it("issues an access token JWT with iss/aud/type=access/sub/sid claims", async () => {
      const email = uniqueEmail("claims");
      const registration = await registerUser(app, { email, displayName: "Claims User" });

      const session = await loginUser(app, { email, password: DEFAULT_PASSWORD });

      const claims = jwt.verify(session.accessToken, ACCESS_TOKEN_SECRET, {
        algorithms: ["HS256"],
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
      }) as jwt.JwtPayload;

      expect(claims.iss).toBe(TOKEN_ISSUER);
      expect(claims.aud).toBe(TOKEN_AUDIENCE);
      expect(claims.type).toBe("access");
      expect(claims.sub).toBe(registration.user.id);
      expect(typeof claims.sid).toBe("string");
      expect((claims.sid as string).length).toBeGreaterThan(0);
    });

    it("writes an identity.user-logged-in audit record", async () => {
      const email = uniqueEmail("audit-login");
      await registerUser(app, { email, displayName: "Audit Login" });

      const session = await loginUser(app, { email, password: DEFAULT_PASSWORD });

      const records = await prisma.auditRecord.findMany({
        where: {
          action: USER_LOGGED_IN_AUDIT_ACTION,
          resourceId: session.user.id,
        },
      });

      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actorType: "USER",
        actorId: session.user.id,
        outcome: "SUCCESS",
      });
    });

    it("does not change the stored password hash on login", async () => {
      const email = uniqueEmail("hash-unchanged");
      const registration = await registerUser(app, {
        email,
        displayName: "Hash Unchanged",
      });

      const before = await prisma.passwordCredential.findUnique({
        where: { userId: registration.user.id },
      });

      await loginUser(app, { email, password: DEFAULT_PASSWORD });

      const after = await prisma.passwordCredential.findUnique({
        where: { userId: registration.user.id },
      });

      expect(after?.passwordHash).toBe(before?.passwordHash);
    });
  });

  describe("Access - GET /api/auth/me", () => {
    it("returns the current user for a valid bearer token", async () => {
      const email = uniqueEmail("me");
      const session = await registerUser(app, { email, displayName: "Me User" });

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(session.accessToken))
        .expect(200);

      expect(response.body).toEqual({
        user: {
          id: session.user.id,
          email,
          displayName: "Me User",
          createdAt: session.user.createdAt,
        },
      });
    });

    it("rejects a request with no Authorization header", async () => {
      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .expect(401);

      expect(response.body).toMatchObject({ code: "AUTHENTICATION_REQUIRED" });
    });

    it("rejects a malformed Authorization header", async () => {
      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set("Authorization", "Bearer not-a-real-jwt")
        .expect(401);

      expect(response.body).toMatchObject({ code: "INVALID_ACCESS_TOKEN" });

      await request(app.getHttpServer())
        .get("/api/auth/me")
        .set("Authorization", "Token some-value")
        .expect(401);
    });

    it("rejects a token signed with the wrong secret", async () => {
      const email = uniqueEmail("wrong-sig");
      const session = await registerUser(app, { email, displayName: "Wrong Sig" });
      const claims = jwt.decode(session.accessToken) as jwt.JwtPayload;

      const forged = signAccessToken({
        sub: claims.sub,
        sid: claims.sid as string,
        secret: "a-completely-different-secret-value-32-chars",
      });

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(forged))
        .expect(401);

      expect(response.body).toMatchObject({ code: "INVALID_ACCESS_TOKEN" });
    });

    it("rejects a token with the wrong issuer", async () => {
      const email = uniqueEmail("wrong-iss");
      const session = await registerUser(app, { email, displayName: "Wrong Iss" });
      const claims = jwt.decode(session.accessToken) as jwt.JwtPayload;

      const forged = signAccessToken({
        sub: claims.sub,
        sid: claims.sid as string,
        issuer: "not-brainz-api",
      });

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(forged))
        .expect(401);

      expect(response.body).toMatchObject({ code: "INVALID_ACCESS_TOKEN" });
    });

    it("rejects a token with the wrong audience", async () => {
      const email = uniqueEmail("wrong-aud");
      const session = await registerUser(app, { email, displayName: "Wrong Aud" });
      const claims = jwt.decode(session.accessToken) as jwt.JwtPayload;

      const forged = signAccessToken({
        sub: claims.sub,
        sid: claims.sid as string,
        audience: "not-brainz-web",
      });

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(forged))
        .expect(401);

      expect(response.body).toMatchObject({ code: "INVALID_ACCESS_TOKEN" });
    });

    it("rejects an expired token", async () => {
      const email = uniqueEmail("expired");
      const session = await registerUser(app, { email, displayName: "Expired User" });
      const claims = jwt.decode(session.accessToken) as jwt.JwtPayload;

      const expiring = signAccessToken({
        sub: claims.sub,
        sid: claims.sid as string,
        expiresIn: 1,
      });

      await sleep(1_100);

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(expiring))
        .expect(401);

      expect(response.body).toMatchObject({ code: "ACCESS_TOKEN_EXPIRED" });
    });

    it("rejects a raw refresh token used as a Bearer access token", async () => {
      const email = uniqueEmail("refresh-as-access");
      const session = await registerUser(app, {
        email,
        displayName: "Refresh As Access",
      });
      const rawRefreshToken = rawTokenFromCookie(session.refreshCookie);

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(rawRefreshToken))
        .expect(401);

      expect(response.body).toMatchObject({ code: "INVALID_ACCESS_TOKEN" });
    });

    it("rejects an access token whose session has been revoked (logout)", async () => {
      const email = uniqueEmail("revoked-session");
      const session = await registerUser(app, {
        email,
        displayName: "Revoked Session",
      });

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", session.refreshCookie)
        .expect(204);

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(session.accessToken))
        .expect(401);

      expect(response.body.code).toBeDefined();
    });

    it("rejects protected POST /api/organizations without a token", async () => {
      const orgCountBefore = await prisma.organization.count();

      const response = await request(app.getHttpServer())
        .post("/api/organizations")
        .send({ name: "No Auth Org" })
        .expect(401);

      expect(response.body).toMatchObject({ code: "AUTHENTICATION_REQUIRED" });
      expect(await prisma.organization.count()).toBe(orgCountBefore);
    });

    it("rejects a legacy actorUserId field on organization creation", async () => {
      const email = uniqueEmail("legacy-actor");
      const session = await registerUser(app, { email, displayName: "Legacy Actor" });

      await request(app.getHttpServer())
        .post("/api/organizations")
        .set(bearer(session.accessToken))
        .send({
          name: "Legacy Actor Org",
          actorUserId: "00000000-0000-4000-8000-000000000000",
        })
        .expect(400);

      expect(await prisma.organization.count()).toBe(0);
    });
  });

  describe("Refresh", () => {
    it("rotates the refresh cookie and returns a new access token; the old refresh token then fails", async () => {
      const email = uniqueEmail("refresh-rotate");
      const registration = await registerUser(app, {
        email,
        displayName: "Refresh Rotate",
      });

      const refreshResponse = await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(200);

      expect(refreshResponse.body.accessToken).not.toBe(registration.accessToken);
      expect(refreshResponse.body).not.toHaveProperty("refreshToken");

      const newCookie = extractRefreshCookie(refreshResponse.headers["set-cookie"]);
      expect(newCookie).not.toBe(registration.refreshCookie);

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(401);
    });

    it("detects reuse of a rotated refresh token, returns 401 REFRESH_TOKEN_REUSED, and revokes the whole family", async () => {
      const email = uniqueEmail("reuse");
      const registration = await registerUser(app, { email, displayName: "Reuse User" });

      const firstRefresh = await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(200);
      const rotatedCookie = extractRefreshCookie(firstRefresh.headers["set-cookie"]);

      const reuseResponse = await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(401);

      expect(reuseResponse.body).toMatchObject({ code: "REFRESH_TOKEN_REUSED" });

      const sessions = await prisma.refreshSession.findMany({
        where: { userId: registration.user.id },
      });
      expect(sessions.every((s) => s.revokedAt !== null)).toBe(true);

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", rotatedCookie)
        .expect(401);
    });

    it("rejects a missing refresh cookie", async () => {
      await request(app.getHttpServer()).post("/api/auth/refresh").expect(401);
    });

    it("rejects a malformed refresh cookie", async () => {
      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", `${REFRESH_COOKIE_NAME}=not-a-real-token`)
        .expect(401);
    });

    it("allows at most one of two concurrent refresh requests with the same cookie to succeed", async () => {
      const email = uniqueEmail("concurrent-refresh");
      const registration = await registerUser(app, {
        email,
        displayName: "Concurrent Refresh",
      });

      const [first, second] = await Promise.all([
        request(app.getHttpServer())
          .post("/api/auth/refresh")
          .set("Cookie", registration.refreshCookie),
        request(app.getHttpServer())
          .post("/api/auth/refresh")
          .set("Cookie", registration.refreshCookie),
      ]);

      const statuses = [first.status, second.status];
      const successCount = statuses.filter((status) => status === 200).length;
      const failureCount = statuses.filter((status) => status !== 200).length;

      expect(successCount).toBeLessThanOrEqual(1);
      expect(successCount + failureCount).toBe(2);
      for (const status of statuses) {
        expect([200, 401]).toContain(status);
      }
    });

    it("issues an access token from refresh that references the replacement session's sid", async () => {
      const email = uniqueEmail("replacement-sid");
      const registration = await registerUser(app, {
        email,
        displayName: "Replacement Sid",
      });
      const originalClaims = jwt.decode(registration.accessToken) as jwt.JwtPayload;

      const refreshResponse = await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(200);

      const newClaims = jwt.decode(refreshResponse.body.accessToken) as jwt.JwtPayload;
      expect(newClaims.sid).not.toBe(originalClaims.sid);

      const replacementSession = await prisma.refreshSession.findUnique({
        where: { id: newClaims.sid as string },
      });
      expect(replacementSession).not.toBeNull();
      expect(replacementSession?.parentSessionId).toBe(originalClaims.sid);
      expect(replacementSession?.revokedAt).toBeNull();
    });

    it("writes an identity.refresh-token-reuse-detected audit record without raw tokens", async () => {
      const email = uniqueEmail("reuse-audit");
      const registration = await registerUser(app, { email, displayName: "Reuse Audit" });
      const rawOriginalToken = rawTokenFromCookie(registration.refreshCookie);

      const firstRefresh = await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(200);
      const rawRotatedToken = rawTokenFromCookie(
        extractRefreshCookie(firstRefresh.headers["set-cookie"]),
      );

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", registration.refreshCookie)
        .expect(401);

      const rotatedRecords = await prisma.auditRecord.findMany({
        where: { action: REFRESH_SESSION_ROTATED_AUDIT_ACTION, actorId: registration.user.id },
      });
      expect(rotatedRecords.length).toBeGreaterThanOrEqual(1);

      const reuseRecords = await prisma.auditRecord.findMany({
        where: {
          action: REFRESH_TOKEN_REUSE_DETECTED_AUDIT_ACTION,
          actorId: registration.user.id,
        },
      });

      expect(reuseRecords).toHaveLength(1);
      expect(reuseRecords[0]).toMatchObject({
        actorType: "USER",
        actorId: registration.user.id,
        outcome: "FAILURE",
      });

      const metadataJson = JSON.stringify(reuseRecords[0]?.metadata ?? {});
      expect(metadataJson).not.toContain(rawOriginalToken);
      expect(metadataJson).not.toContain(rawRotatedToken);
    });
  });

  describe("Logout", () => {
    it("returns 204, clears the cookie, revokes the session, and both refresh and /me subsequently fail", async () => {
      const email = uniqueEmail("logout");
      const session = await registerUser(app, { email, displayName: "Logout User" });

      const logoutResponse = await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", session.refreshCookie)
        .expect(204);

      const setCookie = logoutResponse.headers["set-cookie"];
      const cookies = Array.isArray(setCookie) ? setCookie : [setCookie];
      const clearedCookie = cookies.find((cookie) =>
        cookie?.startsWith(`${REFRESH_COOKIE_NAME}=`),
      );
      expect(clearedCookie).toBeDefined();
      expect(clearedCookie).toMatch(/Expires=Thu, 01 Jan 1970/i);

      const dbSession = await prisma.refreshSession.findFirst({
        where: { userId: session.user.id },
      });
      expect(dbSession?.revokedAt).not.toBeNull();

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", session.refreshCookie)
        .expect(401);

      await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(session.accessToken))
        .expect(401);
    });

    it("returns 204 for missing, malformed, or repeated logout calls", async () => {
      await request(app.getHttpServer()).post("/api/auth/logout").expect(204);

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", `${REFRESH_COOKIE_NAME}=not-a-real-token`)
        .expect(204);

      const email = uniqueEmail("repeated-logout");
      const session = await registerUser(app, {
        email,
        displayName: "Repeated Logout",
      });

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", session.refreshCookie)
        .expect(204);

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", session.refreshCookie)
        .expect(204);
    });

    it("logging out one login family does not revoke an unrelated login family for the same user", async () => {
      const email = uniqueEmail("family-isolation");
      await registerUser(app, { email, displayName: "Family Isolation" });

      const firstLogin = await loginUser(app, { email, password: DEFAULT_PASSWORD });
      const secondLogin = await loginUser(app, { email, password: DEFAULT_PASSWORD });

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", firstLogin.refreshCookie)
        .expect(204);

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", secondLogin.refreshCookie)
        .expect(200);

      await request(app.getHttpServer())
        .post("/api/auth/refresh")
        .set("Cookie", firstLogin.refreshCookie)
        .expect(401);
    });

    it("writes an identity.user-logged-out audit record without token data", async () => {
      const email = uniqueEmail("audit-logout");
      const session = await registerUser(app, { email, displayName: "Audit Logout" });
      const rawRefreshToken = rawTokenFromCookie(session.refreshCookie);

      await request(app.getHttpServer())
        .post("/api/auth/logout")
        .set("Cookie", session.refreshCookie)
        .expect(204);

      const records = await prisma.auditRecord.findMany({
        where: { action: USER_LOGGED_OUT_AUDIT_ACTION, actorId: session.user.id },
      });

      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({
        actorType: "USER",
        actorId: session.user.id,
        outcome: "SUCCESS",
      });

      const metadataJson = JSON.stringify(records[0]?.metadata ?? {});
      expect(metadataJson).not.toContain(rawRefreshToken);
      expect(metadataJson).not.toContain(session.accessToken);
    });
  });

  describe("Actor isolation", () => {
    it("does not let user A act as user B via a client-supplied actorUserId; org ownership always resolves to the authenticated actor", async () => {
      const userA = await registerUser(app, {
        email: uniqueEmail("actor-a"),
        displayName: "Actor A",
      });
      const userB = await registerUser(app, {
        email: uniqueEmail("actor-b"),
        displayName: "Actor B",
      });

      await request(app.getHttpServer())
        .post("/api/organizations")
        .set(bearer(userA.accessToken))
        .send({ name: "Spoof Attempt", actorUserId: userB.user.id })
        .expect(400);

      expect(await prisma.organization.count()).toBe(0);

      const response = await request(app.getHttpServer())
        .post("/api/organizations")
        .set(bearer(userA.accessToken))
        .send({ name: "Actor A Org" })
        .expect(201);

      expect(response.body.owner.userId).toBe(userA.user.id);
      expect(response.body.owner.userId).not.toBe(userB.user.id);

      const memberships = await prisma.organizationMembership.findMany({
        where: { organizationId: response.body.id },
      });
      expect(memberships).toHaveLength(1);
      expect(memberships[0]?.userId).toBe(userA.user.id);
      expect(memberships[0]?.role).toBe("OWNER");
    });
  });

  describe("CORS", () => {
    it("reflects the allowed origin with credentials enabled", async () => {
      const email = uniqueEmail("cors");
      const session = await registerUser(app, { email, displayName: "Cors User" });

      const response = await request(app.getHttpServer())
        .get("/api/auth/me")
        .set(bearer(session.accessToken))
        .set("Origin", "http://localhost:5173")
        .expect(200);

      expect(response.headers["access-control-allow-origin"]).toBe(
        "http://localhost:5173",
      );
      expect(response.headers["access-control-allow-credentials"]).toBe("true");
    });
  });
});
