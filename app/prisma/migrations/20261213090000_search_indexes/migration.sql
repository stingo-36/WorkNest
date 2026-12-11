-- Search uses ILIKE '%text%' (Prisma `contains` + insensitive), which only a trigram index can serve.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateIndex
CREATE INDEX "Ticket_title_trgm_idx" ON "Ticket" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Ticket_ticketId_trgm_idx" ON "Ticket" USING GIN ("ticketId" gin_trgm_ops);
CREATE INDEX "Ticket_projectName_trgm_idx" ON "Ticket" USING GIN ("projectName" gin_trgm_ops);
CREATE INDEX "WorkLog_title_trgm_idx" ON "WorkLog" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Resource_title_trgm_idx" ON "Resource" USING GIN ("title" gin_trgm_ops);

-- Resources are listed newest-edited first.
CREATE INDEX "Resource_userId_updatedAt_idx" ON "Resource"("userId", "updatedAt");
