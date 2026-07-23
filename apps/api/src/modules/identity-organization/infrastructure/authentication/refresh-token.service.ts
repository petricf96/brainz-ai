import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { RefreshTokenService } from "../../application/authentication/refresh-token.port";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";

@Injectable()
export class HmacRefreshTokenService extends RefreshTokenService {
  constructor(@Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig) {
    super();
  }

  generate(): { rawToken: string; tokenHash: string } {
    const rawToken = randomBytes(32).toString("base64url");
    return {
      rawToken,
      tokenHash: this.hash(rawToken),
    };
  }

  hash(rawToken: string): string {
    return createHmac("sha256", this.authConfig.refreshTokenPepper)
      .update(rawToken)
      .digest("hex");
  }

  safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left);
    const rightBuffer = Buffer.from(right);

    if (leftBuffer.length !== rightBuffer.length) {
      return false;
    }

    return timingSafeEqual(leftBuffer, rightBuffer);
  }
}
