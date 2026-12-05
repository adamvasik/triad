-- AlterTable
ALTER TABLE "public"."Organization"
ADD COLUMN "trialEndsAt" TIMESTAMP(3),
ADD COLUMN "webhookSecret" TEXT;

-- AlterTable
ALTER TABLE "public"."MfaDevice"
ADD COLUMN "backupCodeHashes" JSONB;

-- AlterTable
ALTER TABLE "public"."Config"
ADD COLUMN "publishedJsonConfig" JSONB;

-- CreateTable
CREATE TABLE "public"."ConfigVersion" (
    "id" TEXT NOT NULL,
    "configId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "jsonConfig" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConfigVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ConfigVersion_configId_version_key" ON "public"."ConfigVersion"("configId", "version");

-- CreateIndex
CREATE INDEX "ConfigVersion_configId_idx" ON "public"."ConfigVersion"("configId");

-- AddForeignKey
ALTER TABLE "public"."ConfigVersion" ADD CONSTRAINT "ConfigVersion_configId_fkey" FOREIGN KEY ("configId") REFERENCES "public"."Config"("id") ON DELETE CASCADE ON UPDATE CASCADE;
