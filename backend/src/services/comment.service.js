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

export async function createComment(userId, favoriteId, comment, rating) {
    const { count } = await prisma.favorite.updateMany({
        where: { id: favoriteId, userId, comment: null },
        data: { comment, ...(rating === undefined ? {} : { rating }) },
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
        data: { comment: null },
    });

    return count > 0;
}