// Copie este arquivo para "config.js" e preencha. O config.js NÃO vai para o Git (.gitignore).
// Na Vercel, o config.js é gerado automaticamente a partir das variáveis de ambiente.
export const firebaseConfig = {
    apiKey: "AIzaSyA5K1HHDiSK4LvJv3kZHKDg0DfKooD-zHc",
    authDomain: "entraai-app.firebaseapp.com",
    projectId: "entraai-app",
    storageBucket: "entraai-app.firebasestorage.app",
    messagingSenderId: "27167543559",
    appId: "1:27167543559:web:1b0d400acacc8f41edf5a2",
    measurementId: "G-2JK92JP3YH"
};

// E-mails com acesso (em minúsculas). Use os mesmos nas regras do Firestore (firestore.rules).
export const EMAILS_AUTORIZADOS = ["seu.email@gmail.com"];