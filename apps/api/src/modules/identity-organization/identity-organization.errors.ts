export class DuplicateEmailError extends Error {
  constructor() {
    super("A user with this email already exists");
    this.name = "DuplicateEmailError";
  }
}

export class OwnerUserNotFoundError extends Error {
  constructor() {
    super("Owner user not found");
    this.name = "OwnerUserNotFoundError";
  }
}
