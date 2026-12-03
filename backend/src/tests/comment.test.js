import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { readFile } from 'node:fs/promises';
import express from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';
import commentRoutes from '../routes/comment.js';

vi.mock('../config/prisma.js', async () => {
    const { PrismaClient } = await import('../../generated/prisma/client.ts');
    const { PrismaBetterSqlite3 } = await import('@prisma/adapter-better-sqlite3');
    return {
        default: new PrismaClient({
            adapter: new PrismaBetterSqlite3({ url: ':memory:' }),
        }),
    };
});

let server;
let baseUrl;
let token;
let favorite;
let otherFavorite;

async function request(method, id, body, accessToken = token) {
    return fetch(`${baseUrl}/me/favorites/${id}/comment`, {
        method,
        headers: {
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
            'Content-Type': 'application/json',
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
}

async function reviewsRequest(type, tmdbId, accessToken = token) {
    return fetch(`${baseUrl}/me/favorites/reviews/${type}/${tmdbId}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
}

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'comment-test-secret');
    const migration = await readFile(
        new URL('../../prisma/migrations/20261202081719_init/migration.sql', import.meta.url),
        'utf8',
    );
    for (const statement of migration.split(';').filter((sql) => sql.trim())) {
        await prisma.$executeRawUnsafe(statement);
    }
    await prisma.$executeRawUnsafe(`INSERT INTO "User" ("id", "email", "passwordHash") VALUES (100, 'legacy@example.test', 'unused')`);
    await prisma.$executeRawUnsafe(`INSERT INTO "Favorite" ("userId", "tmdbId", "type", "comment", "createdAt") VALUES (100, 100, 'movie', 'Ancien avis', '2020-01-02 03:04:05')`);
    const commentMigration = await readFile(
        new URL('../../prisma/migrations/20261203073000_add_comment_created_at/migration.sql', import.meta.url),
        'utf8',
    );
    for (const statement of commentMigration.split(';').filter((sql) => sql.trim())) {
        await prisma.$executeRawUnsafe(statement);
    }
    const viewMigration = await readFile(
        new URL('../../prisma/migrations/20261203130000_add_media_rating_average_view/migration.sql', import.meta.url),
        'utf8',
    );
    for (const statement of viewMigration.split(';').filter((sql) => sql.trim())) {
        await prisma.$executeRawUnsafe(statement);
    }
    const legacy = await prisma.favorite.findFirst({ where: { userId: 100 } });
    expect(legacy.commentCreatedAt).toBe('2020-01-02T03:04:05.000Z');
    await prisma.favorite.deleteMany({ where: { userId: 100 } });
    await prisma.user.delete({ where: { id: 100 } });
    const user = await prisma.user.create({
        data: { email: 'owner@example.test', passwordHash: 'unused' },
    });
    const other = await prisma.user.create({
        data: { email: 'other@example.test', passwordHash: 'unused' },
    });
    favorite = await prisma.favorite.create({
        data: { userId: user.id, tmdbId: 123, type: 'movie', rating: 4 },
    });
    otherFavorite = await prisma.favorite.create({
        data: { userId: other.id, tmdbId: 123, type: 'movie', comment: 'Privé' },
    });
    token = jwt.sign({ userId: user.id }, process.env.JWT_ACCESS_SECRET);
    const app = express();
    app.use(express.json());
    app.use('/me/favorites', commentRoutes);
    server = await new Promise((resolve, reject) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
        listening.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
    await prisma.favorite.update({ where: { id: favorite.id }, data: { comment: null, commentCreatedAt: null } });
});

afterAll(async () => {
    if (server) {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
    await prisma.$disconnect();
    vi.unstubAllEnvs();
});

test('crée, lit, modifie et supprime le commentaire sans supprimer le favori', async () => {
    const created = await request('POST', favorite.id, { comment: '  Très bon film  ', rating: 5 });
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ comment: 'Très bon film', rating: 5 });
    const createdAt = (await prisma.favorite.findUnique({ where: { id: favorite.id } })).commentCreatedAt;
    expect(Date.parse(createdAt)).not.toBeNaN();

    const read = await request('GET', favorite.id);
    expect(read.status).toBe(200);
    expect(await read.json()).toEqual({ comment: 'Très bon film' });

    const updated = await request('PUT', favorite.id, { comment: '  Excellent  ', rating: 4 });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toEqual({ comment: 'Excellent', rating: 4 });
    expect((await prisma.favorite.findUnique({ where: { id: favorite.id } })).commentCreatedAt).toBe(createdAt);
    expect(await (await request('GET', favorite.id)).json()).toEqual({ comment: 'Excellent' });

    const deleted = await request('DELETE', favorite.id);
    expect(deleted.status).toBe(204);
    expect(await deleted.text()).toBe('');
    expect(await prisma.favorite.findUnique({ where: { id: favorite.id } })).toMatchObject({
        userId: favorite.userId, tmdbId: 123, type: 'movie', rating: 4, comment: null, commentCreatedAt: null,
    });
    expect((await request('GET', favorite.id)).status).toBe(404);
    expect((await request('POST', favorite.id, { comment: 'Nouveau' })).status).toBe(201);
});

test('liste seulement les avis du compte par date de publication décroissante', async () => {
    await prisma.favorite.update({
        where: { id: favorite.id },
        data: { comment: 'Récent', commentCreatedAt: '2026-02-01T10:00:00.000Z', createdAt: '2020-01-01 00:00:00' },
    });
    const older = await prisma.favorite.create({
        data: {
            userId: favorite.userId, tmdbId: 124, type: 'tv', comment: 'Ancien',
            commentCreatedAt: '2026-01-01T10:00:00.000Z', createdAt: '2026-01-02 00:00:00',
        },
    });
    try {
        const response = await fetch(`${baseUrl}/me/favorites/reviews`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        expect(response.status).toBe(200);
        expect((await response.json()).comments.map(({ comment }) => comment)).toEqual(['Récent', 'Ancien']);
        expect((await fetch(`${baseUrl}/me/favorites/reviews`)).status).toBe(401);
    } finally {
        await prisma.favorite.delete({ where: { id: older.id } });
    }
});

test('signale une erreur de chargement des avis du compte', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = vi.spyOn(prisma.favorite, 'findMany').mockRejectedValueOnce(new Error('DB unavailable'));
    try {
        const response = await fetch(`${baseUrl}/me/favorites/reviews`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        expect(response.status).toBe(500);
        expect(await response.json()).toHaveProperty('message');
    } finally {
        failure.mockRestore();
        log.mockRestore();
    }
});

test('liste les commentaires du même film uniquement pour les utilisateurs authentifiés', async () => {
    await prisma.favorite.update({
        where: { id: favorite.id },
        data: { comment: 'À voir absolument', rating: 5 },
    });

    const response = await reviewsRequest('movie', 123);
    expect(response.status).toBe(200);
    expect((await response.json()).comments.map(({ comment, rating }) => ({ comment, rating }))).toEqual(
        expect.arrayContaining([
            { comment: 'Privé', rating: null },
            { comment: 'À voir absolument', rating: 5 },
        ]),
    );

    const seriesResponse = await reviewsRequest('tv', 123);
    expect(seriesResponse.status).toBe(200);
    expect((await seriesResponse.json()).comments).toEqual([]);
    expect((await reviewsRequest('movie', 123, '')).status).toBe(401);
    expect((await reviewsRequest('invalid', 123)).status).toBe(400);
    expect((await reviewsRequest('movie', '0')).status).toBe(400);
});

test('calcule la moyenne des notes des avis du média en ignorant les avis sans note', async () => {
    await prisma.favorite.update({
        where: { id: favorite.id },
        data: { comment: 'Bien', rating: 4 },
    });
    const average = (type) => fetch(`${baseUrl}/me/favorites/reviews/${type}/123/average`, {
        headers: { Authorization: `Bearer ${token}` },
    });

    const response = await average('movie');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ average: 4, count: 1 });
    expect(await (await average('tv')).json()).toEqual({ average: null, count: 0 });
    expect((await fetch(`${baseUrl}/me/favorites/reviews/movie/123/average`)).status).toBe(401);
    expect((await average('invalid')).status).toBe(400);
});

test('refuse la création en double et ne remplace pas le commentaire existant', async () => {
    await request('POST', favorite.id, { comment: 'Original' });
    expect((await request('POST', favorite.id, { comment: 'Remplacement' })).status).toBe(409);
    expect(await (await request('GET', favorite.id)).json()).toEqual({ comment: 'Original' });
});

test('ne crée pas implicitement de commentaire avec PUT et renvoie 404 si absent', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
        expect((await request(method, favorite.id, method === 'PUT' ? { comment: 'Test' } : undefined)).status).toBe(404);
    }
});

test('protège toutes les opérations contre les accès anonymes ou invalides', async () => {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
        const body = ['POST', 'PUT'].includes(method) ? { comment: 'Test' } : undefined;
        for (const accessToken of ['', 'invalide']) {
            expect((await request(method, favorite.id, body, accessToken)).status).toBe(401);
        }
    }
});

test('refuse les favoris tiers, absents et les identifiants invalides', async () => {
    for (const id of [otherFavorite.id, 99999, 'abc', '1.5', '0', '-1', '9007199254740992']) {
        for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
            const body = ['POST', 'PUT'].includes(method) ? { comment: 'Interdit' } : undefined;
            expect((await request(method, id, body)).status).toBe(404);
        }
    }
    expect(await prisma.favorite.findUnique({ where: { id: otherFavorite.id } })).toMatchObject({
        comment: 'Privé',
    });
});

test('refuse les commentaires manquants, vides ou non textuels', async () => {
    for (const method of ['POST', 'PUT']) {
        for (const body of [undefined, null, {}, { comment: '' }, { comment: ' \n ' }, { comment: 123 }, { comment: [] }]) {
            expect((await request(method, favorite.id, body)).status).toBe(400);
        }
    }
    expect(await prisma.favorite.findUnique({ where: { id: favorite.id } })).toMatchObject({
        comment: null,
    });
});

test('refuse les notes hors de l’intervalle autorisé', async () => {
    for (const rating of [0, 6, '5', null]) {
        expect((await request('POST', favorite.id, { comment: 'Avis', rating })).status).toBe(400);
        expect((await request('PUT', favorite.id, { comment: 'Avis', rating })).status).toBe(400);
    }
    expect(await prisma.favorite.findUnique({ where: { id: favorite.id } })).toMatchObject({
        comment: null,
    });
});

test('signale les erreurs de base de données sans annoncer un succès', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
            const operation = method === 'GET' ? 'findFirst' : 'updateMany';
            const failure = vi.spyOn(prisma.favorite, operation).mockRejectedValueOnce(new Error('DB unavailable'));
            try {
                const body = ['POST', 'PUT'].includes(method) ? { comment: 'Test' } : undefined;
                const response = await request(method, favorite.id, body);
                expect(response.status).toBe(500);
                expect(await response.json()).toHaveProperty('message');
            } finally {
                failure.mockRestore();
            }
        }
        expect(log).toHaveBeenCalledTimes(4);
    } finally {
        log.mockRestore();
    }
});
