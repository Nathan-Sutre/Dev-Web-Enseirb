import prisma from '../config/prisma.js';

export function findComment(userId, favoriteId) {
    return prisma.favorite.findFirst({
        where: { id: favoriteId, userId, comment: { not: null } },
        select: { comment: true },
    });
}

export function findMediaComments(tmdbId, type) {
    return prisma.favorite.findMany({
        where: { tmdbId, type, comment: { not: null } },
        select: { comment: true, rating: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
    });
}

export async function findMediaRatingAverage(tmdbId, type) {
    const [row] = await prisma.$queryRaw`
        SELECT ROUND(AVG("rating"), 2) AS "average", COUNT("rating") AS "count"
        FROM "Favorite"
        WHERE "tmdbId" = ${tmdbId}
          AND "type" = ${type}
          AND "comment" IS NOT NULL
          AND "rating" IS NOT NULL
    `;

    return { average: row.average ?? null, count: Number(row.count) };
}

export function findUserComments(userId) {
    return prisma.favorite.findMany({
        where: { userId, comment: { not: null } },
        select: { id: true, tmdbId: true, type: true, comment: true, rating: true, commentCreatedAt: true },
        orderBy: [{ commentCreatedAt: 'desc' }, { id: 'desc' }],
    });
}

export async function createComment(userId, favoriteId, comment, rating) {
    const { count } = await prisma.favorite.updateMany({
        where: { id: favoriteId, userId, comment: null },
        data: { comment, commentCreatedAt: new Date().toISOString(), ...(rating === undefined ? {} : { rating }) },
    });

    return count > 0;
}

export async function updateComment(userId, favoriteId, comment, rating) {
    const { count } = await prisma.favorite.updateMany({
        where: { id: favoriteId, userId, comment: { not: null } },
        data: { comment, ...(rating === undefined ? {} : { rating }) },
    });

    return count > 0;
}

export async function deleteComment(userId, favoriteId) {
    const { count } = await prisma.favorite.updateMany({
        where: { id: favoriteId, userId, comment: { not: null } },
        data: { comment: null, commentCreatedAt: null },
    });

    return count > 0;
}