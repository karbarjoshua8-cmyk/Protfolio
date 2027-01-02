ALTER TABLE "Profile"
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "experienceSummary" TEXT,
  ADD COLUMN IF NOT EXISTS "photoUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "photoPublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "cvUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "cvPublicId" TEXT;

ALTER TABLE "Project"
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "fullDescription" TEXT,
  ADD COLUMN IF NOT EXISTS "completionDate" TEXT,
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "imagePublicId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Project_slug_key" ON "Project"("slug");

CREATE TABLE IF NOT EXISTS "ProjectImage" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "publicId" TEXT,
  "altText" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectImage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProjectImage_projectId_fkey"
    FOREIGN KEY ("projectId") REFERENCES "Project"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ProjectImage_projectId_sortOrder_idx"
  ON "ProjectImage"("projectId", "sortOrder");

ALTER TABLE "Skill"
  ADD COLUMN IF NOT EXISTS "icon" TEXT,
  ADD COLUMN IF NOT EXISTS "visible" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Education"
  ADD COLUMN IF NOT EXISTS "fieldOfStudy" TEXT,
  ADD COLUMN IF NOT EXISTS "certificateUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "certificatePublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "isCurrent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "visible" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Experience"
  ADD COLUMN IF NOT EXISTS "employmentType" TEXT,
  ADD COLUMN IF NOT EXISTS "location" TEXT,
  ADD COLUMN IF NOT EXISTS "responsibilities" TEXT,
  ADD COLUMN IF NOT EXISTS "isCurrent" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "visible" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Service"
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "imagePublicId" TEXT,
  ADD COLUMN IF NOT EXISTS "published" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "SocialLink"
  ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "Resume" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'Resume',
  "url" TEXT,
  "publicId" TEXT,
  "fileBytes" BYTEA,
  "fileMime" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Resume_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "Resume_isActive_idx" ON "Resume"("isActive");

CREATE TABLE IF NOT EXISTS "MediaAsset" (
  "id" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "publicId" TEXT,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "fileBytes" BYTEA,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MediaAsset_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "MediaAsset_createdAt_idx" ON "MediaAsset"("createdAt");
