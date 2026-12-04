-- CreateView
CREATE VIEW IF NOT EXISTS "MediaRatingAverage" AS
SELECT "tmdbId", "type", ROUND(AVG("rating"), 2) AS "average", COUNT("rating") AS "count"
FROM "Favorite"
WHERE "comment" IS NOT NULL AND "rating" IS NOT NULL
GROUP BY "tmdbId", "type";
