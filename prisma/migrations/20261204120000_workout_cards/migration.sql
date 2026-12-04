-- CreateEnum
CREATE TYPE "WorkoutCardFrequency" AS ENUM ('DAILY', 'WEEKLY');

-- CreateEnum
CREATE TYPE "WorkoutCardPeriod" AS ENUM ('WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "WorkoutCard" (
    "id" TEXT NOT NULL,
    "gymId" UUID NOT NULL,
    "memberId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "period" "WorkoutCardPeriod" NOT NULL DEFAULT 'WEEKLY',
    "frequency" "WorkoutCardFrequency" NOT NULL DEFAULT 'WEEKLY',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "content" TEXT NOT NULL,
    "trainerName" TEXT,
    "createdById" TEXT,
    "lastSentAt" TIMESTAMP(3),
    "lastSendError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PtEnrollment" (
    "id" TEXT NOT NULL,
    "gymId" UUID NOT NULL,
    "memberId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "paymentId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PtEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkoutCard_gymId_memberId_idx" ON "WorkoutCard"("gymId", "memberId");

-- CreateIndex
CREATE INDEX "WorkoutCard_gymId_endDate_idx" ON "WorkoutCard"("gymId", "endDate");

-- CreateIndex
CREATE INDEX "PtEnrollment_gymId_memberId_idx" ON "PtEnrollment"("gymId", "memberId");

-- CreateIndex
CREATE INDEX "PtEnrollment_gymId_endDate_idx" ON "PtEnrollment"("gymId", "endDate");

-- AddForeignKey
ALTER TABLE "WorkoutCard" ADD CONSTRAINT "WorkoutCard_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutCard" ADD CONSTRAINT "WorkoutCard_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtEnrollment" ADD CONSTRAINT "PtEnrollment_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtEnrollment" ADD CONSTRAINT "PtEnrollment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "Member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PtEnrollment" ADD CONSTRAINT "PtEnrollment_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

