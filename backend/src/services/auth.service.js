import prisma from '../config/prisma.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { hashToken } from '../utils/utils.js';

// Inscription d'un utilisateur
export async function registerUser(email, password) {
    // Vérifier si l'utilisateur existe déjà
    const existingUser = await prisma.user.findUnique({
        where: { email },
    });

    if (existingUser) {
        const error = new Error('Cette adresse email est déjà utilisée');
        error.status = 409;
        throw error;
    }

    // Hacher le mot de passe
    const passwordHash = await bcrypt.hash(password, 10);

    // Créer l'utilisateur en base de données
    const user = await prisma.user.create({
        data: {
            email,
            passwordHash,
        },
        select: {
            id: true,
            email: true,
            createdAt: true,
        },
    });

    return user;
}

// Connexion d'un utilisateur
export async function loginUser(email, password) {
    // Rechercher l'utilisateur
    const user = await prisma.user.findUnique({
        where: { email },
    });

    if (!user) {
        const error = new Error('Email ou mot de passe incorrect');
        error.status = 401;
        throw error;
    }

    // Vérifier le mot de passe
    const passwordIsValid = await bcrypt.compare(
        password,
        user.passwordHash
    );

    if (!passwordIsValid) {
        const error = new Error('Email ou mot de passe incorrect');
        error.status = 401;
        throw error;
    }

    // Générer les tokens JWT
    const accessToken = jwt.sign(
        { userId: user.id },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '15m' }
    );

    const refreshToken = jwt.sign(
        { userId: user.id },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
    );

    // Calculer la date d'expiration
    const expiresAt = new Date(Date.now() + 7*24*60*60*1000);

    // Enregistrer le refresh token
    await prisma.refreshToken.create({
        data: {
            tokenHash: hashToken(refreshToken),
            userId: user.id,
            expiresAt,
        },
    });

    return {
        accessToken,
        refreshToken,
    };
}

// Renouvellement des tokens
export async function refreshTokens(oldRefreshToken) {
    let decoded;

    // Vérifier la signature et l'expiration du refresh token
    try {
        decoded = jwt.verify(
            oldRefreshToken,
            process.env.JWT_REFRESH_SECRET
        );
    } catch {
        const error = new Error('Refresh token invalide ou expiré');
        error.status = 401;
        throw error;
    }

    // Rechercher en base
    const tokenHash = hashToken(oldRefreshToken);

    const storedToken = await prisma.refreshToken.findUnique({
        where: { tokenHash },
    });

    if ( !storedToken || storedToken.userId !== decoded.userId || storedToken.expiresAt <= new Date()) {
        const error = new Error('Refresh token révoqué ou invalide');
        error.status = 401;
        throw error;
    }

    // Générer les nouveaux tokens
    const accessToken = jwt.sign(
        { userId: decoded.userId },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: '15m' }
    );

    const newRefreshToken = jwt.sign(
        { userId: decoded.userId },
        process.env.JWT_REFRESH_SECRET,
        { expiresIn: '7d' }
    );

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Remplacer l'ancien refresh token par le nouveau
    // Utiliser une transaction garantit que la suppression de l'ancien token et la création du nouveau sont effectuées ensemble
    await prisma.$transaction([
        prisma.refreshToken.delete({
            where: { tokenHash },
        }),
        prisma.refreshToken.create({
            data: {
                tokenHash: hashToken(newRefreshToken),
                userId: decoded.userId,
                expiresAt,
            },
        }),
    ]);

    return {
        accessToken,
        refreshToken: newRefreshToken,
    };
}

// Déconnexion de l'utilisateur
export async function logoutUser(refreshToken) {
    // Calculer l'empreinte du refresh token
    const tokenHash = hashToken(refreshToken);

    // Supprimer le token de la base de données
    // deleteMany pour empêcher les erreurs si le token n'existe déjà plus en base
    const result = await prisma.refreshToken.deleteMany({
        where: {
            tokenHash,
        },
    });

    return result.count > 0;
}

// Modifier le mot de passe
export async function changePassword(userId, currentPassword, newPassword) {
    // Rechercher l'utilisateur connecté
    const user = await prisma.user.findUnique({
        where: { id: userId },
    });
    if (!user) {
        const error = new Error('Utilisateur introuvable');
        error.status = 404;
        throw error;
    }

    // Vérifier l'ancien mot de passe
    const passwordIsValid = await bcrypt.compare(
        currentPassword,
        user.passwordHash
    );
    if (!passwordIsValid) {
        const error = new Error('Mot de passe actuel incorrect');
        error.status = 401;
        throw error;
    }

    // Vérifier la validité du nouveau mot de passe
    if (newPassword.length < 8) {
        const error = new Error('Le nouveau mot de passe doit contenir au moins 8 caractères');
        error.status = 400;
        throw error;
    } else if (bcrypt.compareSync(newPassword, user.passwordHash)) {
        const error = new Error('Le nouveau mot de passe doit être différent de l\'ancien');
        error.status = 400;
        throw error;
    }

    // Hacher le nouveau mot de passe
    const passwordHash = await bcrypt.hash(newPassword, 10);

    // Modifier le mot de passe et révoquer les refresh tokens
    await prisma.$transaction([
        prisma.user.update({
            where: { id: userId },
            data: { passwordHash },
        }),
        prisma.refreshToken.deleteMany({
            where: { userId },
        }),
    ]);

    return { message: 'Mot de passe modifié avec succès' };
}

// Supprimer le compte utilisateur
export async function deleteUser(userId, password) {
    // Rechercher l'utilisateur connecté
    const user = await prisma.user.findUnique({
        where: { id: userId },
    });
    if (!user) {
        const error = new Error('Utilisateur introuvable');
        error.status = 404;
        throw error;
    }

    // Vérifier le mot de passe avant suppression
    const passwordIsValid = await bcrypt.compare(
        password,
        user.passwordHash
    );
    if (!passwordIsValid) {
        const error = new Error('Mot de passe incorrect');
        error.status = 401;
        throw error;
    }

    // Supprimer l'utilisateur
    // Les favoris et refresh tokens seront supprimés grâce à onDelete: Cascade
    await prisma.user.delete({
        where: { id: userId },
    });

    return { message: 'Compte supprimé avec succès' };
}