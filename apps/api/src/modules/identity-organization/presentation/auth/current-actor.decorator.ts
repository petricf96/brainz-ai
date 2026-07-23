import {
  createParamDecorator,
  type ExecutionContext,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import type { AuthenticatedActor } from "../../application/authentication/authenticated-actor";

type RequestWithActor = Request & {
  actor?: AuthenticatedActor;
};

export const CurrentActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedActor => {
    const request = context.switchToHttp().getRequest<RequestWithActor>();

    if (!request.actor) {
      throw new UnauthorizedException({
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentication is required",
      });
    }

    return request.actor;
  },
);
