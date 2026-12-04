CREATE TABLE IF NOT EXISTS "User" (
	id INTEGER PRIMARY KEY,
	email TEXT NOT NULL UNIQUE,
	passwordHash TEXT NOT NULL,
	createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "Favorite" (
	id INTEGER PRIMARY KEY,
	userId INTEGER NOT NULL,
	tmdbId INTEGER NOT NULL,
	type TEXT NOT NULL CHECK (type IN ('movie', 'tv')),
	rating REAL,
	comment TEXT,
	commentCreatedAt TEXT,
	createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
	FOREIGN KEY (userId) REFERENCES "User" (id) ON DELETE CASCADE,
	UNIQUE (userId, tmdbId, type)
);

CREATE INDEX IF NOT EXISTS "Favorite_tmdbId_type_idx" ON "Favorite" ("tmdbId", "type");

CREATE VIEW IF NOT EXISTS "MediaRatingAverage" AS
SELECT "tmdbId", "type", ROUND(AVG("rating"), 2) AS "average", COUNT("rating") AS "count"
FROM "Favorite"
WHERE "comment" IS NOT NULL AND "rating" IS NOT NULL
GROUP BY "tmdbId", "type";
