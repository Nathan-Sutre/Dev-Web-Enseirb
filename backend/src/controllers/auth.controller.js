import { registerUser, loginUser, logoutUser, refreshTokens, changePassword, deleteUser } from '../services/auth.service.js';

// Inscription d'un utilisateur
export async function register(req, res) {
    try {
        const { email, password } = req.body;

        // Vérifier que les champs sont présents
        if (!email || !password) {
            return res.status(400).json({
                message: 'Email et mot de passe obligatoires',
            });
        }

        // Créer le compte
        const user = await registerUser(email, password);

        return res.status(201).json({
            message: 'Inscription réussie',
            user,
        });

    } catch (error) {
        console.error('Erreur inscription :', error);

        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Une erreur est survenue lors de l’inscription',
        });
    }
}

// Connexion d'un utilisateur
export async function login(req, res) {
    try {
        const {email, password} = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: 'Email et mot de passe obligatoires',
            });
        }

        const tokens = await loginUser(email, password);
        return res.status(200).json(tokens);
    } catch (error) {
        console.error('Erreur de connexion :', error);
        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Une erreur est survenue lors de la connexion',
        });
    }
}

// Renouvellement des tokens
export async function refresh(req, res) {
    try {
        const refreshToken = req.headers['x-refresh-token'];

        if (!refreshToken) {
            return res.status(401).json({
                message: 'Refresh token manquant',
            });
        }

        const tokens = await refreshTokens(refreshToken);

        return res.status(200).json(tokens);

    } catch (error) {
        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Erreur lors du renouvellement des tokens',
        });
    }
}

// Déconnexion d'un utilisateur
export async function logout(req, res) {
    try {
        const refreshToken = req.headers['x-refresh-token'];

        if (!refreshToken) {
            return res.status(400).json({
                message: 'Refresh token manquant',
            });
        }

        await logoutUser(refreshToken);

        return res.status(200).json({
            message: 'Déconnexion réussie',
        });

    } catch (error) {
        console.error('Erreur déconnexion :', error);

        return res.status(500).json({
            message: 'Une erreur est survenue lors de la déconnexion',
        });
    }
}

// Changement du mot de passe
export async function changeUserPassword(req, res) {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                message: 'Mot de passe actuel et nouveau mot de passe obligatoires',
            });
        }
        const result = await changePassword(
            req.userId,
            currentPassword,
            newPassword
        );
        return res.status(200).json(result);
    } catch (error) {
        console.error('Erreur changement mot de passe :', error);
        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Une erreur est survenue lors du changement de mot de passe',
        });
    }
}

// Suppression du compte de l'utilisateur
export async function deleteAccount(req, res) {
    try {
        const { password } = req.body;
        if (!password) {
            return res.status(400).json({
                message: 'Mot de passe obligatoire',
            });
        }
        const result = await deleteUser(req.userId, password);
        return res.status(200).json(result);
    } catch (error) {
        console.error('Erreur suppression compte :', error);
        return res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : 'Une erreur est survenue lors de la suppression du compte',
        });
    }
}