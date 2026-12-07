-- AlterTable
ALTER TABLE "Resource" ADD COLUMN "sourceEmailDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "GmailImport" ADD COLUMN "checkedVersion" INTEGER NOT NULL DEFAULT 0;
