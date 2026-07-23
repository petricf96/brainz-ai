import { Inject, Injectable } from "@nestjs/common";
import * as argon2 from "argon2";
import { PasswordHasher } from "../../application/authentication/password-hasher.port";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";

@Injectable()
export class Argon2PasswordHasher extends PasswordHasher {
  constructor(@Inject(AUTH_CONFIG) private readonly authConfig: AuthConfig) {
    super();
  }

  async hash(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: this.authConfig.argon2MemoryCostKiB,
      timeCost: this.authConfig.argon2TimeCost,
      parallelism: this.authConfig.argon2Parallelism,
    });
  }

  async verify(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }
}
