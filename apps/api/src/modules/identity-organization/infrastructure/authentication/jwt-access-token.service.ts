import { Inject, Injectable } from "@nestjs/common";
import jwt from "jsonwebtoken";
import {
  AccessTokenService,
  type AccessTokenClaims,
  type IssuedAccessToken,
} from "../../application/authentication/access-token.port";
import {
  AccessTokenExpiredError,
  InvalidAccessTokenError,
} from "../../application/authentication/authentication.errors";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";

@Injectable()
export class JwtAccessTokenService extends AccessTokenService {
  constructor(@Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig) {
    super();
  }

  issue(input: {
    userId: string;
    sessionId: string;
  }): IssuedAccessToken {
    const accessToken = jwt.sign(
      {
        type: "access",
        sid: input.sessionId,
      },
      this.authConfig.accessTokenSecret,
      {
        algorithm: "HS256",
        subject: input.userId,
        expiresIn: this.authConfig.accessTokenTtlSeconds,
        issuer: this.authConfig.tokenIssuer,
        audience: this.authConfig.tokenAudience,
      },
    );

    const decoded = jwt.decode(accessToken);

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      typeof decoded.iat !== "number" ||
      typeof decoded.exp !== "number" ||
      typeof decoded.sub !== "string" ||
      typeof decoded.iss !== "string"
    ) {
      throw new Error("Failed to issue access token");
    }

    const audience = Array.isArray(decoded.aud)
      ? decoded.aud[0]
      : decoded.aud;

    if (typeof audience !== "string") {
      throw new Error("Failed to issue access token audience");
    }

    const sid =
      typeof (decoded as { sid?: unknown }).sid === "string"
        ? (decoded as { sid: string }).sid
        : input.sessionId;

    return {
      accessToken,
      accessTokenExpiresAt: new Date(decoded.exp * 1_000),
      claims: {
        sub: decoded.sub,
        sid,
        type: "access",
        iat: decoded.iat,
        exp: decoded.exp,
        iss: decoded.iss,
        aud: audience,
      },
    };
  }

  verify(token: string): AccessTokenClaims {
    try {
      const payload = jwt.verify(token, this.authConfig.accessTokenSecret, {
        algorithms: ["HS256"],
        issuer: this.authConfig.tokenIssuer,
        audience: this.authConfig.tokenAudience,
      });

      if (typeof payload === "string" || payload === null) {
        throw new InvalidAccessTokenError();
      }

      const { sub, sid, type, iat, exp, iss, aud } = payload as Record<
        string,
        unknown
      >;

      if (typeof sub !== "string" || sub.length === 0) {
        throw new InvalidAccessTokenError("Access token subject is missing");
      }

      if (typeof sid !== "string" || sid.length === 0) {
        throw new InvalidAccessTokenError("Access token session id is missing");
      }

      if (type !== "access") {
        throw new InvalidAccessTokenError("Access token type is invalid");
      }

      if (typeof iat !== "number" || typeof exp !== "number") {
        throw new InvalidAccessTokenError();
      }

      if (typeof iss !== "string") {
        throw new InvalidAccessTokenError();
      }

      const audience = Array.isArray(aud) ? aud[0] : aud;
      if (typeof audience !== "string") {
        throw new InvalidAccessTokenError();
      }

      return {
        sub,
        sid,
        type: "access",
        iat,
        exp,
        iss,
        aud: audience,
      };
    } catch (error) {
      if (error instanceof InvalidAccessTokenError) {
        throw error;
      }

      if (error instanceof jwt.TokenExpiredError) {
        throw new AccessTokenExpiredError();
      }

      throw new InvalidAccessTokenError();
    }
  }
}
