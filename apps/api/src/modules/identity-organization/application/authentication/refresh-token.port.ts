export abstract class RefreshTokenService {
  abstract generate(): {
    rawToken: string;
    tokenHash: string;
  };

  abstract hash(rawToken: string): string;

  abstract safeEqual(left: string, right: string): boolean;
}
