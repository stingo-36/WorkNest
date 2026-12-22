-- Issues the user opened count as contributions too.
ALTER TABLE "Contribution" ADD COLUMN "reportedAt" TIMESTAMP(3);

-- GitLab numbers issues per project, so a number alone no longer names one issue.
DROP INDEX "Contribution_userId_issueNumber_key";
CREATE UNIQUE INDEX "Contribution_userId_project_issueNumber_key" ON "Contribution"("userId", "project", "issueNumber");
