import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  InternalServerErrorException,
  Logger,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type {
  GetCurrentUserResponse,
  LoginResponse,
  RefreshResponse,
  RegisterResponse,
} from "@brainz/contracts";
import type { Request, Response } from "express";
import { GetCurrentUserUseCase } from "../../application/authentication/get-current-user.use-case";
import { LoginUseCase } from "../../application/authentication/login.use-case";
import { LogoutUseCase } from "../../application/authentication/logout.use-case";
import { RefreshSessionUseCase } from "../../application/authentication/refresh-session.use-case";
import { RegisterAuthUseCase } from "../../application/authentication/register-auth.use-case";
import {
  AuthenticationError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  RefreshTokenReusedError,
} from "../../application/authentication/authentication.errors";
import {
  AUTH_CONFIG,
  type AuthConfig,
} from "../../infrastructure/authentication/auth.config";
import type { AuthenticatedActor } from "../../application/authentication/authenticated-actor";
import { CurrentActor } from "./current-actor.decorator";
import { LoginRequestDto } from "./dto/login.request";
import { RegisterAuthRequest } from "./dto/register-auth.request";
import { Public } from "./public.decorator";

@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly registerAuthUseCase: RegisterAuthUseCase,
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshSessionUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly getCurrentUserUseCase: GetCurrentUserUseCase,
    @Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig,
  ) {}

  @Public()
  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() body: RegisterAuthRequest,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RegisterResponse> {
    try {
      if (
        Buffer.byteLength(body.password, "utf8") > 1_024
      ) {
        throw new InvalidRegistrationInputError(
          "Password must be at most 1024 bytes",
        );
      }

      const result = await this.registerAuthUseCase.execute({
        email: body.email,
        password: body.password,
        displayName: body.displayName,
        userAgent: request.headers["user-agent"] ?? null,
        ipAddress: request.ip,
      });

      this.setRefreshCookie(response, result.refreshToken);

      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        user: result.user,
      };
    } catch (error) {
      this.mapAuthError(error, "registration");
    }
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginRequestDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<LoginResponse> {
    try {
      const result = await this.loginUseCase.execute({
        email: body.email,
        password: body.password,
        userAgent: request.headers["user-agent"] ?? null,
        ipAddress: request.ip,
      });

      this.setRefreshCookie(response, result.refreshToken);

      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        user: result.user,
      };
    } catch (error) {
      this.mapAuthError(error, "login");
    }
  }

  @Public()
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RefreshResponse> {
    try {
      const rawRefreshToken = this.readRefreshCookie(request);
      const result = await this.refreshSessionUseCase.execute({
        rawRefreshToken,
        userAgent: request.headers["user-agent"] ?? null,
        ipAddress: request.ip,
      });

      this.setRefreshCookie(response, result.refreshToken);

      return {
        accessToken: result.accessToken,
        accessTokenExpiresAt: result.accessTokenExpiresAt,
        user: result.user,
      };
    } catch (error) {
      this.clearRefreshCookie(response);

      if (error instanceof RefreshTokenReusedError) {
        throw new UnauthorizedException({
          code: error.code,
          message: error.message,
        });
      }

      this.mapAuthError(error, "refresh");
    }
  }

  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    try {
      await this.logoutUseCase.execute({
        rawRefreshToken: this.readRefreshCookie(request),
      });
    } catch (error) {
      this.logger.error(
        "Unexpected error during logout",
        error instanceof Error ? error.message : "Unknown error",
      );
    } finally {
      this.clearRefreshCookie(response);
    }
  }

  @Get("me")
  async me(
    @CurrentActor() actor: AuthenticatedActor,
  ): Promise<GetCurrentUserResponse> {
    try {
      return await this.getCurrentUserUseCase.execute(actor);
    } catch (error) {
      this.mapAuthError(error, "current user");
    }
  }

  private readRefreshCookie(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[this.authConfig.refreshCookieName];
    return typeof value === "string" ? value : undefined;
  }

  private setRefreshCookie(response: Response, rawToken: string): void {
    response.cookie(this.authConfig.refreshCookieName, rawToken, {
      httpOnly: true,
      secure: this.authConfig.refreshCookieSecure,
      sameSite: "lax",
      path: "/api/auth",
      maxAge: this.authConfig.refreshTokenTtlSeconds * 1_000,
    });
  }

  private clearRefreshCookie(response: Response): void {
    response.clearCookie(this.authConfig.refreshCookieName, {
      httpOnly: true,
      secure: this.authConfig.refreshCookieSecure,
      sameSite: "lax",
      path: "/api/auth",
    });
  }

  private mapAuthError(error: unknown, action: string): never {
    if (error instanceof InvalidRegistrationInputError) {
      throw new BadRequestException({
        code: error.code,
        message: error.message,
      });
    }

    if (error instanceof EmailAlreadyRegisteredError) {
      throw new ConflictException({
        code: error.code,
        message: error.message,
      });
    }

    if (error instanceof InvalidCredentialsError) {
      throw new UnauthorizedException({
        code: error.code,
        message: error.message,
      });
    }

    if (error instanceof AuthenticationError) {
      throw new UnauthorizedException({
        code: error.code,
        message: error.message,
      });
    }

    this.logger.error(
      `Unexpected error during ${action}`,
      error instanceof Error ? error.message : "Unknown error",
    );
    throw new InternalServerErrorException();
  }
}
