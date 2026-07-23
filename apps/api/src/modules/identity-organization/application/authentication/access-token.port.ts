export type AccessTokenClaims = {
  sub: string;
  sid: string;
  type: "access";
  iat: number;
  exp: number;
  iss: string;
  aud: string;
};

export type IssuedAccessToken = {
  accessToken: string;
  accessTokenExpiresAt: Date;
  claims: AccessTokenClaims;
};

export abstract class AccessTokenService {
  abstract issue(input: {
    userId: string;
    sessionId: string;
  }): IssuedAccessToken;

  abstract verify(token: string): AccessTokenClaims;
}
