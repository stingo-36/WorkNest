-- CreateTable
CREATE TABLE "StudySubject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT 'blue',
    "checkpointLabel" TEXT,
    "checkpointDate" DATE,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudySubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyChapter" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyChapter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyChapterLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "chapterId" TEXT NOT NULL,
    "notePageId" TEXT,
    "resourceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudyChapterLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudySubject_userId_order_idx" ON "StudySubject"("userId", "order");

-- CreateIndex
CREATE INDEX "StudyChapter_userId_idx" ON "StudyChapter"("userId");

-- CreateIndex
CREATE INDEX "StudyChapter_subjectId_order_idx" ON "StudyChapter"("subjectId", "order");

-- CreateIndex
CREATE INDEX "StudyChapterLink_userId_idx" ON "StudyChapterLink"("userId");

-- CreateIndex
CREATE INDEX "StudyChapterLink_notePageId_idx" ON "StudyChapterLink"("notePageId");

-- CreateIndex
CREATE INDEX "StudyChapterLink_resourceId_idx" ON "StudyChapterLink"("resourceId");

-- CreateIndex
CREATE UNIQUE INDEX "StudyChapterLink_chapterId_notePageId_key" ON "StudyChapterLink"("chapterId", "notePageId");

-- CreateIndex
CREATE UNIQUE INDEX "StudyChapterLink_chapterId_resourceId_key" ON "StudyChapterLink"("chapterId", "resourceId");

-- AddForeignKey
ALTER TABLE "StudySubject" ADD CONSTRAINT "StudySubject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapter" ADD CONSTRAINT "StudyChapter_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapter" ADD CONSTRAINT "StudyChapter_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "StudySubject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapterLink" ADD CONSTRAINT "StudyChapterLink_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapterLink" ADD CONSTRAINT "StudyChapterLink_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "StudyChapter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapterLink" ADD CONSTRAINT "StudyChapterLink_notePageId_fkey" FOREIGN KEY ("notePageId") REFERENCES "NotePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudyChapterLink" ADD CONSTRAINT "StudyChapterLink_resourceId_fkey" FOREIGN KEY ("resourceId") REFERENCES "Resource"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A link points at exactly one thing: a Notes page or a Resource (Prisma has no CHECK, so it lives here).
ALTER TABLE "StudyChapterLink" ADD CONSTRAINT "StudyChapterLink_one_target" CHECK (("notePageId" IS NULL) <> ("resourceId" IS NULL));
