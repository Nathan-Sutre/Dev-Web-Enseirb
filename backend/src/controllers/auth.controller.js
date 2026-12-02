
import { registerUser, loginUser } from '../services/auth.service.js';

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