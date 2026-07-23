import type { INestApplication } from "@nestjs/common";
import { ValidationPipe } from "@nestjs/common";
import type { TestingModule } from "@nestjs/testing";
import { Test } from "@nestjs/testing";
import cookieParser from "cookie-parser";
import request from "supertest";
import type { App } from "supertest/types";
import { PrismaService } from "../src/infrastructure/database/prisma.service";
import { AppModule } from "../src/app.module";
import {
  AUTH_CONFIG,
  type AuthConfig,
} from "../src/modules/identity-organization/infrastructure/authentication/auth.config";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
};

export type AuthSession = {
  user: AuthUser;
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshCookie: string;
};

export async function createTestApp(): Promise<{
  app: INestApplication;
  moduleFixture: TestingModule;
}> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication();
  const authConfig = moduleFixture.get<AuthConfig>(AUTH_CONFIG);

  app.setGlobalPrefix("api");
  app.use(cookieParser());
  app.enableCors({
    origin: authConfig.allowedOrigins,
    credentials: true,
    allowedHeaders: ["Authorization", "Content-Type"],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();

  return { app, moduleFixture };
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  await prisma.processedOutboxMessage.deleteMany();
  await prisma.outboxMessage.deleteMany();
  await prisma.auditRecord.deleteMany();
  await prisma.memory.deleteMany();
  await prisma.knowledgeProposal.deleteMany();
  await prisma.processingRun.deleteMany();
  await prisma.source.deleteMany();
  await prisma.brainMembership.deleteMany();
  await prisma.brain.deleteMany();
  await prisma.organizationMembership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.refreshSession.deleteMany();
  await prisma.passwordCredential.deleteMany();
  await prisma.user.deleteMany();
}

export function bearer(accessToken: string): { Authorization: string } {
  return { Authorization: `Bearer ${accessToken}` };
}

export function extractRefreshCookie(
  setCookieHeader: string | string[] | undefined,
  cookieName = "brainz_refresh_token",
): string {
  const values = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];

  const match = values.find((value) => value.startsWith(`${cookieName}=`));

  if (!match) {
    throw new Error(`Missing ${cookieName} cookie`);
  }

  return match.split(";")[0]!;
}

export async function registerUser(
  app: INestApplication<App>,
  input: {
    email: string;
    password?: string;
    displayName?: string;
  },
): Promise<AuthSession> {
  const password = input.password ?? "password-12345";
  const displayName = input.displayName ?? "Test User";

  const response = await request(app.getHttpServer())
    .post("/api/auth/register")
    .send({
      email: input.email,
      password,
      displayName,
    })
    .expect(201);

  return {
    user: response.body.user,
    accessToken: response.body.accessToken,
    accessTokenExpiresAt: response.body.accessTokenExpiresAt,
    refreshCookie: extractRefreshCookie(response.headers["set-cookie"]),
  };
}

export async function loginUser(
  app: INestApplication<App>,
  input: {
    email: string;
    password: string;
  },
): Promise<AuthSession> {
  const response = await request(app.getHttpServer())
    .post("/api/auth/login")
    .send(input)
    .expect(200);

  return {
    user: response.body.user,
    accessToken: response.body.accessToken,
    accessTokenExpiresAt: response.body.accessTokenExpiresAt,
    refreshCookie: extractRefreshCookie(response.headers["set-cookie"]),
  };
}
