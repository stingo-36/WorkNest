-- Reports cover any date range picked in New report (2026-12-17), not only a sprint.
-- Existing reports were one per sprint: their range ends on the sprint's last day,
-- worked out from the owner's sprint length.
ALTER TABLE "SprintReport" ADD COLUMN "endDate" DATE;

UPDATE "SprintReport" AS r
SET "endDate" = r."sprintStart" + (u."sprintLengthDays" - 1)
FROM "User" AS u
WHERE u."id" = r."userId";

ALTER TABLE "SprintReport" ALTER COLUMN "endDate" SET NOT NULL;

-- DropIndex
DROP INDEX "SprintReport_userId_sprintStart_key";

-- CreateIndex
CREATE UNIQUE INDEX "SprintReport_userId_sprintStart_endDate_key" ON "SprintReport"("userId", "sprintStart", "endDate");
