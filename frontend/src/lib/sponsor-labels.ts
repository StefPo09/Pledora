import type { SponsorStatus } from "./api";

export const STATUS_LABEL: Record<SponsorStatus, string> = {
  PROSPECT: "Prospect",
  ACTIVE: "Active",
  PAUSED: "Paused",
  FORMER: "Former",
};

const ACTIVITY_LABEL: Record<string, string> = {
  "sponsor.created": "Sponsor created",
  "sponsor.updated": "Sponsor details updated",
  "sponsor.contact_added": "Contact added",
  "sponsor.contact_updated": "Contact updated",
  "sponsor.contact_removed": "Contact removed",
};

/** Human wording for an audit action; unknown actions fall back to the raw code so nothing is hidden. */
export const describeActivity = (action: string): string => ACTIVITY_LABEL[action] ?? action;
