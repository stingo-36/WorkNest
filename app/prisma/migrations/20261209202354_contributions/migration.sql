-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "project" TEXT,
    "title" TEXT NOT NULL,
    "issueNumber" INTEGER,
    "issueUrl" TEXT,
    "mergeRequest" INTEGER,
    "problem" TEXT NOT NULL DEFAULT '',
    "commentDraft" TEXT NOT NULL DEFAULT '',
    "commitMessage" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "folder" TEXT,
    "branch" TEXT,
    "fixedAt" TIMESTAMP(3),
    "pushedAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "commentedAt" TIMESTAMP(3),
    "mergedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "heldSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "uncommitted" INTEGER NOT NULL DEFAULT 0,
    "unpushed" INTEGER NOT NULL DEFAULT 0,
    "macSeenAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MacConnection" (
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "authVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastCheckedAt" TIMESTAMP(3),

    CONSTRAINT "MacConnection_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE INDEX "Contribution_userId_removedAt_createdAt_idx" ON "Contribution"("userId", "removedAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_userId_issueNumber_key" ON "Contribution"("userId", "issueNumber");

-- CreateIndex
CREATE UNIQUE INDEX "MacConnection_tokenHash_key" ON "MacConnection"("tokenHash");

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MacConnection" ADD CONSTRAINT "MacConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
