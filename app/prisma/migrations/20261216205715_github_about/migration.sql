-- CreateTable
CREATE TABLE "GithubAbout" (
    "connectionId" TEXT NOT NULL,
    "repoId" TEXT NOT NULL,
    "about" TEXT NOT NULL DEFAULT '',
    "state" TEXT NOT NULL,
    "pushedAt" TEXT,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GithubAbout_pkey" PRIMARY KEY ("connectionId","repoId")
);

-- AddForeignKey
ALTER TABLE "GithubAbout" ADD CONSTRAINT "GithubAbout_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "GithubConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
