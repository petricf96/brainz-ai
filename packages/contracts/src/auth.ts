export type RegisterRequest = {
  email: string;
  password: string;
  displayName: string;
};

export type LoginRequest = {
  email: string;
  password: string;
};

export type AuthenticatedUser = {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
};

export type AuthTokensResponse = {
  accessToken: string;
  accessTokenExpiresAt: string;
  user: AuthenticatedUser;
};

export type RegisterResponse = AuthTokensResponse;

export type LoginResponse = AuthTokensResponse;

export type RefreshResponse = AuthTokensResponse;

export type GetCurrentUserResponse = {
  user: AuthenticatedUser;
};
