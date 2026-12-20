-- Rename Role.name to Role.key: the column is a machine identifier
-- (unique per organization, referenced by code literals), not a display
-- name. Display text lives in Role.label.
ALTER TABLE "Role" RENAME COLUMN "name" TO "key";

ALTER INDEX "Role_organizationId_name_key" RENAME TO "Role_organizationId_key_key";
