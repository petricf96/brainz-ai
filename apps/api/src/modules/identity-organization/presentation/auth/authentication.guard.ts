import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { AuthenticateRequestUseCase } from "../../application/authentication/authenticate-request.use-case";
import type { AuthenticatedActor } from "../../application/authentication/authenticated-actor";
import { AuthenticationError } from "../../application/authentication/authentication.errors";
import { IS_PUBLIC_KEY } from "./public.decorator";

type RequestWithActor = Request & {
  actor?: AuthenticatedActor;
};

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authenticateRequest: AuthenticateRequestUseCase,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithActor>();

    try {
      request.actor = await this.authenticateRequest.execute(
        request.headers.authorization,
      );
      return true;
    } catch (error) {
      if (error instanceof AuthenticationError) {
        throw new UnauthorizedException({
          code: error.code,
          message: error.message,
        });
      }

      throw error;
    }
  }
}
