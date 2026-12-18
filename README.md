# Classe 1B - Punti

App della classe per segnare le azioni dei compagni, assegnare punti
secondo il regolamento e vedere le classifiche dei gruppi e delle persone.

**Ideata e creata da Simone Rusticali.**

Funziona bene sul telefono e anche sul computer. Non servono abbonamenti:
GitHub Pages e Firebase hanno piani gratuiti più che sufficienti per una classe.

## Cosa fa

- Registrazione con nome, cognome, password, foto profilo facoltativa
  e scelta Studente oppure Professore/Professoressa.
  L'accesso viene ricordato sul dispositivo.
- Simone Rusticali, registrandosi per primo, diventa amministratore.
  Solo lui può nominare i rappresentanti di classe, creare i gruppi,
  assegnare le persone ai gruppi, nominare il rappresentante di ogni
  gruppo e correggere i nomi scritti male. Non può vedere le password
  degli altri: restano private.
- Le nuove registrazioni restano in attesa: gli studenti vengono
  approvati dai rappresentanti di classe o da Simone; il professore
  o la professoressa viene approvato solo da Simone.
- Navigazione breve per gli studenti: Home, Persone, Classifica, Altro.
  In Altro stanno Regole, Gruppi, Cronologia, Notifiche e
  Domande e richieste; i rappresentanti hanno anche Gestione. Il profilo si apre toccando la propria foto
  in alto a destra.
- Il professore / la professoressa vede Classifica, Regole e, da Altro,
  Domande e richieste (più il proprio profilo toccando la foto in alto
  a destra): non può modificare punti, regole o gruppi.
- Regolamento con regole positive e negative, da -15 a +15 punti.
  Le regole le creano solo i rappresentanti e compaiono subito per tutti.
- Qualsiasi studente può aggiungere un'azione a un compagno o a se stesso
  dalla lista Persone, con il tasto **+ Azione** a fianco del nome, scegliendo
  la regola da una lista divisa in positive e negative. I punti vengono
  assegnati solo se un rappresentante approva; chi ha segnalato non può
  approvare o rifiutare la propria segnalazione, deve farlo un altro
  rappresentante. Se nella stessa giornata arrivano segnalazioni uguali
  (stessa persona e stessa regola), le approvazioni le raggruppano come
  possibile doppione: si può approvarne una sola (le altre restano in
  cronologia come doppioni, senza punti), approvarle tutte se è successo
  più volte, o rifiutarle. Poi l'azione entra nella cronologia e aggiorna
  punti della persona e del gruppo per tutti, in tempo reale, con notifica
  e suono.
- I rappresentanti possono silenziare chi spamma o segnala cose non vere:
  un utente silenziato non può aggiungere azioni. Possono anche eliminare
  account studente finti o sbagliati da Gestione (non altri rappresentanti,
  non il professore, mai l'amministratore); Simone può eliminare chiunque
  tranne se stesso. L'eliminazione rimuove profilo, punti, azioni,
  notifiche, richieste e appartenenza ai gruppi, e il nome torna libero: se era
  impersonato, il vero studente può registrarsi di nuovo.
- In **Altro > Domande e richieste** ogni utente approvato può inviare
  una domanda, una richiesta o segnalare un problema con l'app.
  Le richieste arrivano ai rappresentanti di classe: Simone è il centro
  problemi dell'app, le legge con i rappresentanti, risponde e fa gli
  aggiornamenti o le correzioni necessarie. Ognuno vede solo le proprie
  richieste e le risposte; i rappresentanti vedono tutte quelle in arrivo,
  possono rispondere, segnarle lette, chiuderle, riaprirle o eliminare
  lo spam con conferma. Una nuova richiesta notifica i rappresentanti e
  una risposta notifica chi l'ha inviata.
- Al primo ingresso con account approvato, studenti e rappresentanti
  vedono un breve tutorial (5 schermate) con esempi animati di punti,
  + Azione, approvazioni, classifica e sezioni in Altro. Si può saltare,
  si vede una sola volta per account su quel dispositivo e si può
  rivedere da **Altro > Rivedi il tutorial**. Il professore o la
  professoressa non ha il tutorial.
- Le azioni importanti (uscire, rifiutare, silenziare, nominare o togliere
  un rappresentante, eliminare) chiedono sempre conferma.
- Ogni sezione ha un colore proprio e la voce attiva in basso è evidente,
  così si capisce subito dove si è. Animazioni morbide, suoni sobri,
  niente emoji.

## Installarla su iPhone e iPad (gratis)

Su iPhone e iPad l'app si installa come app Web dalla schermata Home,
senza App Store e senza costi Apple Developer. È la stessa app online:
stesso account, stessi punti e stessi aggiornamenti.

1. Apri il link dell'app in **Safari**.
2. Tocca **Condividi**.
3. Scegli **Aggiungi alla schermata Home**.
4. Tocca **Aggiungi**: l'icona **Classe 1B** compare tra le app.

Dentro l'app, da iPhone/iPad Safari non ancora installata, in **Altro**
compare anche la voce **Installa su iPhone** con questi passi. Se l'app
è già aperta dalla schermata Home, la voce non compare. Serve internet
per account e punti in tempo reale: il service worker mette in cache solo
icone, sfondo e manifest, mentre codice e dati Firebase restano live.

## Due modalità

### Modalità demo (subito, senza configurare nulla)

Se `config.js` è vuoto, l'app funziona in modalità demo:
i dati restano salvati **solo sul dispositivo che la apre**
(nel browser, in localStorage). Serve per provarla:
registra Simone, esci, registra un compagno, rientra come Simone,
approvalo, crea regole, gruppi e azioni.

Attenzione: in demo ogni telefono vede solo i propri dati.
Per la classe vera serve la modalità online qui sotto.

In demo le password non vengono salvate in chiaro:
viene salvato solo un hash con salt. Resta comunque una demo locale,
non un sistema di sicurezza vero.

### Modalità online per tutta la classe (Firebase gratuito)

GitHub Pages ospita solo pagine statiche: da solo non può tenere
account, punti condivisi e aggiornamenti in tempo reale.
Per quello l'app usa **Firebase** (Authentication + Firestore),
che ha un piano gratuito adatto a una classe.
La foto profilo è una piccola immagine compressa salvata nel profilo:
non serve Firebase Storage, che può richiedere un piano a pagamento.
Dal profilo la foto si salva da sola appena viene scelta da computer o
telefono (JPG, PNG, WebP e altri formati leggibili dal browser vengono
ridimensionati automaticamente; le foto HEIC non leggibili dal browser
vanno prima salvate come JPG o PNG).

## Passi per andare online (tutto gratuito)

### 1. Crea il progetto Firebase

1. Vai su https://console.firebase.google.com e accedi con l'account Google.
2. Premi **Aggiungi progetto**, dagli un nome (esempio: `classe-1b-punti`)
   e segui i passi. Google Analytics non serve: puoi disattivarlo.
3. Nella pagina del progetto premi l'icona **Web** (`</>`) per aggiungere
   un'app Web, dagli un soprannome e registra l'app.
4. Firebase ti mostra un blocco `firebaseConfig` con dei valori.
   Copiali dentro `config.js`, al posto delle virgolette vuote.
   Esempio di come deve diventare (valori inventati):

   ```js
   window.APP_CONFIG = {
     firebaseConfig: {
       apiKey: "AIza...",
       authDomain: "classe-1b-punti.firebaseapp.com",
       projectId: "classe-1b-punti",
       storageBucket: "classe-1b-punti.appspot.com",
       messagingSenderId: "1234567890",
       appId: "1:1234567890:web:abcdef"
     }
   };
   ```

   Questi valori non sono password segrete: la protezione dei dati
   è data dalle regole di sicurezza del passo 3.

### 2. Attiva accesso e database

1. Nel menu di Firebase vai in **Authentication** > **Inizia** >
   scheda **Sign-in method** > attiva **Email/Password**.
2. Vai in **Firestore Database** > **Crea database** >
   scegli la modalità **produzione** e una località europea
   (esempio: `eur3` o `europe-west`).

### 3. Pubblica le regole di sicurezza

1. In **Firestore Database** apri la scheda **Regole**.
2. Cancella quello che c'è e incolla tutto il contenuto di
   `firestore.rules`.
3. Premi **Pubblica**.

Queste regole fanno rispettare i ruoli anche fuori dall'app:
solo i rappresentanti creano regole, approvano azioni e leggono o
rispondono a Domande e richieste; ogni utente vede solo le proprie
richieste. Solo Simone approva il professore, nomina i rappresentanti
e gestisce i gruppi, e nessuno può leggere le password altrui.

### 4. Metti l'app su GitHub Pages

1. Crea un nuovo repository su GitHub (esempio: `classe-1b-punti`).
   Può essere pubblico: nel codice non ci sono segreti.
2. Carica tutti i file di questa cartella nel repository:
   `index.html`, `style.css`, `app.js`, `config.js`,
   `sfondo-1b.jpg`, `manifest.webmanifest`, `sw.js`, `icon-192.png`,
   `icon-512.png`, `apple-touch-icon.png`, `firestore.rules`, `README.md`.
   (Da telefono o computer: **Add file** > **Upload files**.)
3. Nel repository vai in **Settings** > **Pages**,
   in **Source** scegli **Deploy from a branch**,
   ramo `main`, cartella `/ (root)`, e salva.
4. Dopo un minuto circa GitHub mostra il link pubblico,
   del tipo `https://tuonome.github.io/classe-1b-punti/`.

### 5. Primo accesso di Simone (importante)

1. **Prima di condividere il link con la classe**, apri tu il link
   e registrati come **Simone Rusticali** con la tua password.
   Così il tuo account diventa amministratore e resta bloccato
   agli altri.
2. Poi condividi il link con i compagni e con il professore.
   Ognuno si registra e tu (o i rappresentanti) approvi gli account
   da **Altro** > **Gestione**.
3. Crea i gruppi dalla sezione **Gruppi**, assegna le persone
   e nomina il rappresentante di ogni gruppo.
4. Le prime quattro regole di esempio vengono create da sole quando
   un rappresentante entra e non ci sono ancora regole. Puoi aggiungerne
   altre da **Altro** > **Regole** ed eliminarle da amministratore.

## Limiti onesti (da sapere)

- **Limite per IP / account multipli:** non è possibile farlo davvero
  con GitHub Pages e Firebase gratuito, perché serve un server proprio
  che controlli gli indirizzi IP. Il controllo vero in questa app è
  l'**approvazione dei rappresentanti**: un account falso o doppio
  non entra finché un rappresentante non lo approva, e chi spamma
  può essere silenziato. Non fidatevi di chi promette un limite per IP
  su una pagina statica.
- **Password dimenticata:** l'app usa un'email interna univoca
  (l'utente vede solo nome e cognome), quindi non esiste una vera
  casella email a cui mandare il recupero password. Se qualcuno
  dimentica la password, un rappresentante o Simone elimina il suo
  account da **Altro** > **Gestione**, poi la persona si registra
  di nuovo e va riapprovata. I punti legati al vecchio account
  andrebbero persi: meglio scegliere una password ricordabile.
  Da dentro l'app, invece, ognuno può cambiare la propria password
  dal profilo (foto in alto a destra) conoscendo quella attuale.
- **Account eliminati:** dal browser non si può cancellare l'account
  di accesso Firebase Auth di un'altra persona. Resta senza profilo e
  l'app gli impedisce di rientrare; siccome le nuove registrazioni
  usano email interne univoche, il nome torna libero per il vero
  studente. Solo Simone, dalla console Firebase, può rimuovere anche
  quel residuo in Authentication, ma non è necessario per l'app.
- **Notifiche:** arrivano subito dentro l'app, con suono. Le notifiche
  del telefono/computer fuori dall'app funzionano solo se l'utente le
  attiva dal pulsante in Notifiche e il browser le supporta; su alcuni
  telefoni, con l'app chiusa, possono non arrivare. Non è un sistema
  di notifiche push professionale (quello richiederebbe un server).
- **Piano gratuito Firebase:** per una classe è più che sufficiente.
  Se un giorno i limiti gratuiti venissero superati, Firebase blocca
  il servizio fino al giorno dopo invece di far pagare a sorpresa,
  finché non si attiva un piano a pagamento.
- **Demo locale:** i dati demo restano su un solo dispositivo e
  spariscono se si cancellano i dati del browser. Non usarla per la
  classe vera.

## File

- `index.html` — pagina principale
- `style.css` — aspetto, animazioni, ottimizzazione telefono
- `app.js` — tutta la logica (demo locale e Firebase online)
- `config.js` — qui vanno incollati i valori di Firebase
- `firestore.rules` — regole di sicurezza da pubblicare su Firebase
- `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`,
  `apple-touch-icon.png` — installazione gratuita su iPhone/iPad e
  altri dispositivi come app Web dalla schermata Home
- `sfondo-1b.jpg` — immagine di sfondo della classe
- `README.md` — questo file

Foto profilo: scelta da PC/telefono con salvataggio automatico, retry e verifica; se il salvataggio fallisce resta il pulsante "Riprova a salvare la foto" senza riselezionare il file.
