import { readFile, readdir } from 'node:fs/promises';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import prisma from '../config/prisma.js';
import authRoutes from '../routes/auth.js';
import favoritesRoutes from '../routes/favorites.js';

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

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'account-test-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'account-test-refresh');

    const migrations = new URL('../../prisma/migrations/', import.meta.url);
    const entries = await readdir(migrations, { withFileTypes: true });
    const folders = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    for (const folder of folders) {
        const sql = await readFile(new URL(folder + '/migration.sql', migrations), 'utf8');
        for (const statement of sql.split(';').filter((part) => part.trim())) {
            await prisma.$executeRawUnsafe(statement);
        }
    }

    const app = express();
    app.use(express.json());
    app.use('/auth', authRoutes);
    app.use('/me/favorites', favoritesRoutes);
    server = await new Promise((resolve, reject) => {
        const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
        listening.once('error', reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
    try {
        if (server) {
            await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
        }
    } finally {
        await prisma.$disconnect();
        vi.unstubAllEnvs();
    }
});

afterEach(() => vi.restoreAllMocks());

function request(path, { method = 'GET', body, token, refreshToken } = {}) {
    return fetch(baseUrl + path, {
        method,
        headers: {
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(refreshToken ? { 'X-Refresh-Token': refreshToken } : {}),
        },
        body: JSON.stringify(body),
    });
}

const password = 'mot-de-passe-de-test';

async function createAccount(email) {
    const response = await request('/auth/register', { method: 'POST', body: { email, password } });
    expect(response.status).toBe(201);
    return (await response.json()).user;
}

async function login(email) {
    const response = await request('/auth/login', { method: 'POST', body: { email, password } });
    expect(response.status).toBe(200);
    return response.json();
}

test('inscrit un compte, hache le mot de passe et refuse les identifiants incorrects', async () => {
    const email = 'connexion@example.test';
    const user = await createAccount(email);
    expect(user.email).toBe(email);
    expect(user).not.toHaveProperty('passwordHash');
    const stored = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(stored.passwordHash).not.toBe(password);

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const duplicate = await request('/auth/register', { method: 'POST', body: { email, password } });
    expect(duplicate.status).toBe(409);
    const denied = await request('/auth/login', { method: 'POST', body: { email, password: 'incorrect' } });
    expect(denied.status).toBe(401);

    const { accessToken } = await login(email);
    const favorites = await request('/me/favorites', { token: accessToken });
    expect(favorites.status).toBe(200);
    expect(await favorites.json()).toEqual([]);
});

test('renouvelle une session et révoque le jeton de renouvellement à la déconnexion', async () => {
    const email = 'session@example.test';
    await createAccount(email);
    const { refreshToken } = await login(email);

    // Décale uniquement la lecture de l'heure pour obtenir deux JWT distincts.
    const decoded = jwt.decode(refreshToken);
    vi.spyOn(Date, 'now').mockReturnValue((decoded.iat + 1) * 1000);

    const refreshed = await request('/auth/refresh', { method: 'POST', refreshToken });
    expect(refreshed.status).toBe(200);
    const renewed = await refreshed.json();
    expect(renewed.refreshToken).not.toBe(refreshToken);
    expect((await request('/auth/refresh', { method: 'POST', refreshToken })).status).toBe(401);
    expect((await request('/me/favorites', { token: renewed.accessToken })).status).toBe(200);

    const logout = await request('/auth/logout', { method: 'POST', refreshToken: renewed.refreshToken });
    expect(logout.status).toBe(200);
    expect((await request('/auth/refresh', { method: 'POST', refreshToken: renewed.refreshToken })).status).toBe(401);
});

test('isole les favoris par compte et distingue un film d’une série de même identifiant', async () => {
    await createAccount('proprietaire@example.test');
    await createAccount('autre@example.test');
    const { accessToken: ownerToken } = await login('proprietaire@example.test');
    const { accessToken: otherToken } = await login('autre@example.test');
    const path = '/me/favorites';

    expect((await request(path)).status).toBe(401);
    const add = (type, tmdbId = 42) => request(path, {
        method: 'POST', body: { tmdbId, type }, token: ownerToken,
    });
    expect((await add('movie', 0)).status).toBe(400);
    const movie = await add('movie');
    expect(movie.status).toBe(201);
    const { id } = await movie.json();
    expect((await add('movie')).status).toBe(409);
    expect((await add('tv')).status).toBe(201);

    const remove = (token) => request(`${path}/${id}`, { method: 'DELETE', token });
    expect((await remove(otherToken)).status).toBe(404);
    expect(await (await request(path, { token: otherToken })).json()).toEqual([]);
    expect(await (await request(path, { token: ownerToken })).json()).toHaveLength(2);
    expect((await remove(ownerToken)).status).toBe(204);
    expect(await (await request(path, { token: ownerToken })).json()).toMatchObject([
        { tmdbId: 42, type: 'tv' },
    ]);
});

test('modifie le mot de passe puis supprime le compte et ses favoris', async () => {
    const email = 'cycle-compte@example.test';
    const newPassword = 'nouveau-mot-de-passe';
    await createAccount(email);
    const { accessToken, refreshToken } = await login(email);

    const change = await request('/auth/password', {
        method: 'PUT', token: accessToken, body: { currentPassword: password, newPassword },
    });
    expect(change.status).toBe(200);
    expect((await request('/auth/refresh', { method: 'POST', refreshToken })).status).toBe(401);

    const connect = (password) => request('/auth/login', { method: 'POST', body: { email, password } });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await connect(password)).status).toBe(401);
    const signedIn = await connect(newPassword);
    expect(signedIn.status).toBe(200);
    const tokens = await signedIn.json();

    const added = await request('/me/favorites', {
        method: 'POST', token: tokens.accessToken, body: { tmdbId: 42, type: 'movie' },
    });
    expect(added.status).toBe(201);
    const favorite = await added.json();

    const removeAccount = (password) => request('/auth/account', {
        method: 'DELETE', token: tokens.accessToken, body: { password },
    });
    expect((await removeAccount(password)).status).toBe(401);
    expect((await removeAccount(newPassword)).status).toBe(200);
    expect((await connect(newPassword)).status).toBe(401);
    expect((await request('/auth/refresh', {
        method: 'POST', refreshToken: tokens.refreshToken,
    })).status).toBe(401);
    expect(await prisma.favorite.findUnique({ where: { id: favorite.id } })).toBeNull();
});
