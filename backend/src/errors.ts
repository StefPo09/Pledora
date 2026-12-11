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

/** The invited email already belongs to a member of the organization. */
export class AlreadyMemberError extends Error {
  constructor() {
    super("That person is already a member of this organization.");
    this.name = "AlreadyMemberError";
  }
}

/** Token unknown, expired, revoked or already used. Deliberately not more specific. */
export class InvalidInvitationError extends Error {
  constructor() {
    super("This invitation is invalid or has expired.");
    this.name = "InvalidInvitationError";
  }
}

/** The signed-in user's email differs from the invited email. */
export class InvitationEmailMismatchError extends Error {
  constructor() {
    super("This invitation was sent to a different email address.");
    this.name = "InvitationEmailMismatchError";
  }
}

/** Another sponsor in the same organization already has this company name (case-insensitive). */
export class DuplicateSponsorError extends Error {
  constructor() {
    super("A sponsor with this name already exists.");
    this.name = "DuplicateSponsorError";
  }
}

/** Sponsors that have agreements cannot be deleted; end or reassign the agreements first. */
export class SponsorHasAgreementsError extends Error {
  constructor() {
    super("This sponsor has agreements and cannot be deleted.");
    this.name = "SponsorHasAgreementsError";
  }
}
