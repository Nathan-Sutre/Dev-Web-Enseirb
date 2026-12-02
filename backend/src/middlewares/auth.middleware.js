import jwt from 'jsonwebtoken';

// Vérification de la validité du token pour accéder aux routes protégées
export function authenticate(req, res, next) {
    // Récupérer le token dans l'en-tête Authorization
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'Token manquant',
        });
    }

    const token = authHeader.split(' ')[1];

    try {
        // Vérifier le token
        const decoded = jwt.verify(
            token,
            process.env.JWT_ACCESS_SECRET
        );

        // Récupérer l'identifiant de l'utilisateur
        req.userId = decoded.userId;

        // Autoriser la suite de la requête
        next();

    } catch (error) {
        return res.status(401).json({
            message: 'Token invalide ou expiré',
        });
    }
}