import prisma from '../config/prisma.js';

export function findFavorites(userId) {
    return prisma.favorite.findMany({
        where: { userId },
    });
}

export function createFavorite(userId, tmdbId, type) {
    return prisma.favorite.create({
        data: { userId, tmdbId, type },
    });
}

export async function deleteFavorite(userId, id) {
    const { count } = await prisma.favorite.deleteMany({
        where: { id, userId },
    });

    return count > 0;
}