-- CreateTable
CREATE TABLE "DrupalAccount" (
    "userId" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DrupalAccount_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "DrupalAccount" ADD CONSTRAINT "DrupalAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
