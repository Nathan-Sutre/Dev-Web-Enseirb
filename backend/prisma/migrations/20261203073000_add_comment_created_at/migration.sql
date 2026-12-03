ALTER TABLE "Favorite" ADD COLUMN "commentCreatedAt" TEXT;

UPDATE "Favorite"
SET "commentCreatedAt" = strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt")
WHERE "comment" IS NOT NULL;
