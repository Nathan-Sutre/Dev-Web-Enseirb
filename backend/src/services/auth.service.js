
import prisma from '../config/prisma.js';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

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

    return {
        accessToken,
        refreshToken,
    };
}