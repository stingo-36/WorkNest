-- CreateTable
CREATE TABLE "ClaudeConnection" (
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "authVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "ClaudeConnection_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClaudeConnection_tokenHash_key" ON "ClaudeConnection"("tokenHash");

-- AddForeignKey
ALTER TABLE "ClaudeConnection" ADD CONSTRAINT "ClaudeConnection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
