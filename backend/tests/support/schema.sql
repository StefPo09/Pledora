-- TEST-ONLY SUBSET of the schema, hand-written so integration tests can run where the Prisma
-- migration engine is unavailable. It covers only the tables used by the auth/organization code.
-- It is NOT a migration. The authoritative schema is prisma/schema.prisma; create real migrations
-- with `npm run db:migrate`. If these ever disagree, schema.prisma wins and this file must be fixed.
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;

CREATE TYPE "Role" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');
CREATE TYPE "SponsorStatus" AS ENUM ('PROSPECT', 'ACTIVE', 'PAUSED', 'FORMER');
CREATE TYPE "AgreementStatus" AS ENUM ('DRAFT', 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED');
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED');
CREATE TYPE "PlanTier" AS ENUM ('STARTER', 'ORGANIZATION', 'PROFESSIONAL', 'AGENCY');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELED', 'INCOMPLETE');

CREATE TABLE users (
  id uuid PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text,
  "avatarUrl" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE organizations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  "logoPath" text,
  website text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE memberships (
  id uuid PRIMARY KEY,
  "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role "Role" NOT NULL DEFAULT 'MEMBER',
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX memberships_user_org ON memberships("userId", "organizationId");
CREATE INDEX memberships_org ON memberships("organizationId");

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  plan "PlanTier" NOT NULL DEFAULT 'STARTER',
  status "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "stripeCustomerId" text UNIQUE,
  "stripeSubscriptionId" text UNIQUE,
  "currentPeriodEnd" timestamp(3),
  "cancelAtPeriodEnd" boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE activity_logs (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  "actorId" uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  "entityType" text NOT NULL,
  "entityId" text,
  metadata jsonb,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX activity_logs_org_created ON activity_logs("organizationId", "createdAt");

CREATE TABLE invitations (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role "Role" NOT NULL DEFAULT 'MEMBER',
  "tokenHash" text NOT NULL UNIQUE,
  status "InvitationStatus" NOT NULL DEFAULT 'PENDING',
  "invitedById" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  "expiresAt" timestamp(3) NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX invitations_org_status ON invitations("organizationId", status);
CREATE INDEX invitations_email ON invitations(email);

CREATE TABLE sponsors (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  "companyName" text NOT NULL,
  "logoPath" text,
  industry text,
  website text,
  description text,
  email text,
  phone text,
  address text,
  status "SponsorStatus" NOT NULL DEFAULT 'PROSPECT',
  "internalNotes" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);
CREATE UNIQUE INDEX sponsors_org_name ON sponsors("organizationId", "companyName");
CREATE INDEX sponsors_org_status ON sponsors("organizationId", status);

CREATE TABLE sponsor_contacts (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL,
  "sponsorId" uuid NOT NULL REFERENCES sponsors(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text,
  email text,
  phone text,
  "isPrimary" boolean NOT NULL DEFAULT false,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);
CREATE INDEX sponsor_contacts_org ON sponsor_contacts("organizationId");
CREATE INDEX sponsor_contacts_sponsor ON sponsor_contacts("sponsorId");

-- Only to prove ON DELETE RESTRICT: a sponsor with agreements cannot be deleted.
-- projectId/packageId are plain columns here (the projects/packages tables are not part of this subset).
CREATE TABLE agreements (
  id uuid PRIMARY KEY,
  "organizationId" uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  "sponsorId" uuid NOT NULL REFERENCES sponsors(id) ON DELETE RESTRICT,
  "projectId" uuid,
  "packageId" uuid,
  title text NOT NULL,
  description text,
  value decimal(14,2) NOT NULL DEFAULT 0,
  currency varchar(3) NOT NULL DEFAULT 'EUR',
  "startDate" timestamp(3),
  "endDate" timestamp(3),
  status "AgreementStatus" NOT NULL DEFAULT 'DRAFT',
  "internalNotes" text,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL
);
