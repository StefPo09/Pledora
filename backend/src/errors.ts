export class NotFoundError extends Error {
  constructor(what = "resource") {
    super(`${what} not found`);
    this.name = "NotFoundError";
  }
}

/** Thrown when an action would leave an organization without an owner. */
export class LastOwnerError extends Error {
  constructor() {
    super("An organization must keep at least one owner.");
    this.name = "LastOwnerError";
  }
}

export class UnauthorizedError extends Error {
  constructor(message = "Authentication required") {
    super(message);
    this.name = "UnauthorizedError";
  }
}
