-- CreateTable
CREATE TABLE "VisitLimitEvent" (
    "id" TEXT NOT NULL,
    "gymId" UUID NOT NULL,
    "memberId" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "firstEntryAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "blockedUntil" TIMESTAMP(3) NOT NULL,
    "cardStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "cardError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VisitLimitEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VisitLimitEvent_attendanceId_key" ON "VisitLimitEvent"("attendanceId");

-- CreateIndex
CREATE INDEX "VisitLimitEvent_gymId_createdAt_idx" ON "VisitLimitEvent"("gymId", "createdAt");

-- CreateIndex
CREATE INDEX "VisitLimitEvent_memberId_idx" ON "VisitLimitEvent"("memberId");
