import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { OutboxModule } from "../../infrastructure/outbox/outbox.module";
import { AuditModule } from "../audit/audit.module";
import { AccessTokenService } from "./application/authentication/access-token.port";
import { AuthenticateRequestUseCase } from "./application/authentication/authenticate-request.use-case";
import { GetCurrentUserUseCase } from "./application/authentication/get-current-user.use-case";
import { LoginUseCase } from "./application/authentication/login.use-case";
import { LogoutUseCase } from "./application/authentication/logout.use-case";
import { PasswordHasher } from "./application/authentication/password-hasher.port";
import { RefreshSessionUseCase } from "./application/authentication/refresh-session.use-case";
import { RefreshTokenService } from "./application/authentication/refresh-token.port";
import { RegisterAuthUseCase } from "./application/authentication/register-auth.use-case";
import { CreateOrganizationUseCase } from "./application/create-organization/create-organization.use-case";
import { ListAccessibleOrganizationsUseCase } from "./application/list-accessible-organizations/list-accessible-organizations.use-case";
import { Argon2PasswordHasher } from "./infrastructure/authentication/argon2-password-hasher";
import {
  AUTH_CONFIG,
  resolveAuthConfig,
  type AuthConfig,
} from "./infrastructure/authentication/auth.config";
import { JwtAccessTokenService } from "./infrastructure/authentication/jwt-access-token.service";
import { RefreshSessionRepository } from "./infrastructure/authentication/refresh-session.repository";
import { HmacRefreshTokenService } from "./infrastructure/authentication/refresh-token.service";
import { AuthController } from "./presentation/auth/auth.controller";
import { AuthenticationGuard } from "./presentation/auth/authentication.guard";
import { IdentityOrganizationController } from "./presentation/identity-organization.controller";

@Module({
  imports: [DatabaseModule, OutboxModule, AuditModule, ConfigModule],
  controllers: [AuthController, IdentityOrganizationController],
  providers: [
    CreateOrganizationUseCase,
    ListAccessibleOrganizationsUseCase,
    RegisterAuthUseCase,
    LoginUseCase,
    RefreshSessionUseCase,
    LogoutUseCase,
    GetCurrentUserUseCase,
    AuthenticateRequestUseCase,
    RefreshSessionRepository,
    {
      provide: AUTH_CONFIG,
      useFactory: (configService: ConfigService): AuthConfig =>
        resolveAuthConfig({
          AUTH_ACCESS_TOKEN_SECRET: configService.get("AUTH_ACCESS_TOKEN_SECRET"),
          AUTH_ACCESS_TOKEN_TTL_SECONDS: configService.get(
            "AUTH_ACCESS_TOKEN_TTL_SECONDS",
          ),
          AUTH_REFRESH_TOKEN_PEPPER: configService.get(
            "AUTH_REFRESH_TOKEN_PEPPER",
          ),
          AUTH_REFRESH_TOKEN_TTL_SECONDS: configService.get(
            "AUTH_REFRESH_TOKEN_TTL_SECONDS",
          ),
          AUTH_TOKEN_ISSUER: configService.get("AUTH_TOKEN_ISSUER"),
          AUTH_TOKEN_AUDIENCE: configService.get("AUTH_TOKEN_AUDIENCE"),
          AUTH_REFRESH_COOKIE_NAME: configService.get(
            "AUTH_REFRESH_COOKIE_NAME",
          ),
          AUTH_REFRESH_COOKIE_SECURE: configService.get(
            "AUTH_REFRESH_COOKIE_SECURE",
          ),
          AUTH_ALLOWED_ORIGINS: configService.get("AUTH_ALLOWED_ORIGINS"),
          AUTH_ARGON2_MEMORY_COST_KIB: configService.get(
            "AUTH_ARGON2_MEMORY_COST_KIB",
          ),
          AUTH_ARGON2_TIME_COST: configService.get("AUTH_ARGON2_TIME_COST"),
          AUTH_ARGON2_PARALLELISM: configService.get("AUTH_ARGON2_PARALLELISM"),
          WEB_ORIGIN: configService.get("WEB_ORIGIN"),
        }),
      inject: [ConfigService],
    },
    {
      provide: PasswordHasher,
      useClass: Argon2PasswordHasher,
    },
    {
      provide: AccessTokenService,
      useClass: JwtAccessTokenService,
    },
    {
      provide: RefreshTokenService,
      useClass: HmacRefreshTokenService,
    },
    AuthenticationGuard,
    {
      provide: APP_GUARD,
      useExisting: AuthenticationGuard,
    },
  ],
  exports: [AccessTokenService, RefreshTokenService, AUTH_CONFIG],
})
export class IdentityOrganizationModule {}
