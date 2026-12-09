-- CreateTable
CREATE TABLE "NoteArtifact" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "html" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoteArtifact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NoteArtifact_userId_createdAt_idx" ON "NoteArtifact"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "NoteArtifact" ADD CONSTRAINT "NoteArtifact_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
