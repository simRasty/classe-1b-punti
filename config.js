// Configurazione Firebase (gratuita).
//
// Finché apiKey resta vuoto, l'app funziona in MODALITÀ DEMO:
// i dati restano salvati solo sul dispositivo che la apre.
//
// Per attivarla per tutta la classe:
// 1. Crea un progetto gratuito su https://console.firebase.google.com
// 2. Aggiungi un'app Web e copia qui sotto i valori che Firebase ti mostra.
// 3. Attiva Authentication > Email/Password e crea il database Firestore.
// 4. Pubblica le regole contenute in firestore.rules.
// I passi completi, in italiano semplice, sono nel file README.md.
//
// Nota: questi valori non sono password. La protezione dei dati
// è data dalle regole di sicurezza di Firestore (firestore.rules).
window.APP_CONFIG = {
  firebaseConfig: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  }
};
