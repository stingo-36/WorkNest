-- AlterTable
ALTER TABLE "Contribution" ADD COLUMN     "answeredAt" TIMESTAMP(3),
ADD COLUMN     "issueState" TEXT,
ADD COLUMN     "repliedAt" TIMESTAMP(3),
ADD COLUMN     "repliedBy" TEXT,
ADD COLUMN     "replyText" TEXT NOT NULL DEFAULT '';
