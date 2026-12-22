# Classe 1B - Punti

App della classe per segnare le azioni dei compagni, assegnare punti
secondo il regolamento e vedere le classifiche dei gruppi e delle persone.

**Ideata e creata da Simone Rusticali.**

Funziona bene sul telefono e anche sul computer. Non servono abbonamenti:
GitHub Pages e Firebase hanno piani gratuiti più che sufficienti per una classe.

## Cosa fa

- Registrazione con nome, cognome, password, foto profilo facoltativa
  e scelta Studente oppure Professore/Professoressa.
  L'accesso viene ricordato sul dispositivo. Ogni campo password ha il
  bottoncino occhio **Mostra/Nascondi** per controllare cosa si scrive.
  L'app non si ingrandisce e non si rimpicciolisce: niente zoom con
  due dita, doppio tocco o rotella con Ctrl; scroll e tocchi restano
  normali.
- Simone Rusticali, registrandosi per primo, diventa amministratore.
  Solo lui può nominare o togliere i rappresentanti di classe ed
  eliminare account. I rappresentanti hanno gli altri poteri
  dell'amministratore: approvano studenti e professoressa,
  creano/modificano/eliminano gruppi e regole, assegnano le persone
  ai gruppi, nominano il rappresentante di ogni gruppo, correggono i
  nomi scritti male, silenziano e scrivono le comunicazioni.
  Nessuno può vedere le password degli altri.
- Le nuove registrazioni restano in attesa e vengono approvate dai
  rappresentanti di classe, professoressa compresa.
- In **Home** c'è la sezione **Comunicazioni**: messaggi dei
  rappresentanti che vedono solo gli studenti. La professoressa non
  la vede e non può leggerla. I rappresentanti possono pubblicare,
  modificare ed eliminare le comunicazioni (massimo 500 caratteri);
  una nuova comunicazione notifica gli studenti.
- Navigazione breve per gli studenti: Home, Persone, Classifica, Altro.
  In Altro stanno Regole, Gruppi, Cronologia, Notifiche e
  Domande e richieste; i rappresentanti hanno anche Gestione. Il profilo si apre toccando la propria foto
  in alto a destra.
- Il professore / la professoressa vede Classifica, Regole e, da Altro,
  Domande e richieste (più il proprio profilo toccando la foto in alto
  a destra): non vede le Comunicazioni e non può modificare punti,
  regole o gruppi.
- Regolamento con regole positive e negative, da -15 a +15 punti.
  I rappresentanti creano, modificano (titolo e punti) ed eliminano le
  regole; compaiono subito per tutti. Modificare una regola vale per
  le azioni future: le azioni già approvate conservano i punti che
  avevano quando sono state approvate.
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
  e suono. Un'azione messa per sbaglio si può togliere: i rappresentanti
  da **Gestione** (in attesa) o da **Cronologia** (già approvata, i punti
  si tolgono subito da classifica e gruppi), sempre con conferma; uno
  studente può togliere solo le proprie segnalazioni ancora in attesa,
  da **Cronologia > Le tue segnalazioni in attesa**.
- I rappresentanti possono silenziare chi spamma o segnala cose non vere:
  un utente silenziato non può aggiungere azioni. Solo
  Simone/amministratore elimina account finti o sbagliati da Gestione
  (studenti, rappresentanti e professoressa, mai se stesso e mai
  l'amministratore); rappresentanti, studenti e professoressa non
  eliminano account e nessuno elimina il proprio account approvato.
  L'eliminazione rimuove profilo, punti, azioni,
  notifiche, richieste, comunicazioni e appartenenza ai gruppi, e il nome
  torna libero: se era impersonato, il vero studente può registrarsi di nuovo.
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
i rappresentanti hanno gli stessi poteri dell'amministratore tranne
nominare altri rappresentanti ed eliminare account (solo Simone);
approvano studenti e
professoressa, gestiscono gruppi, regole e comunicazioni (lette solo
dagli studenti), tolgono azioni sbagliate e rispondono a Domande e
richieste. Uno studente toglie solo le proprie segnalazioni in attesa,
la professoressa non toglie azioni e non legge le comunicazioni, e
nessuno può leggere le password altrui.

**Importante per gli aggiornamenti:** quando cambia `firestore.rules`
va ripubblicato in Firebase Console, altrimenti le nuove funzioni
vengono rifiutate dal database.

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
   e nomina il rappresentante di ogni gruppo. Possono farlo anche
   gli altri rappresentanti di classe.
4. Le prime quattro regole di esempio vengono create da sole quando
   un rappresentante entra e non ci sono ancora regole. I rappresentanti
   possono aggiungerne, modificarle ed eliminarle da **Altro** > **Regole**.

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
  dimentica la password, Simone/amministratore elimina il suo
  account da **Altro** > **Gestione**, poi la persona si registra
  di nuovo e va riapprovata. I punti legati al vecchio account
  andrebbero persi: meglio scegliere una password ricordabile.
  Da dentro l'app, invece, ognuno può cambiare la propria password
  dal profilo (foto in alto a destra) scrivendo solo la nuova due
  volte, senza la password vecchia. Limite Firebase: se l'accesso è
  vecchio, Firebase può chiedere un accesso recente; in quel caso
  l'app dice di uscire, rientrare con la password attuale e subito
  dopo cambiare password dal profilo, sempre senza scriverla nel form.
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

Aggiornamento v16: rappresentanti con gli stessi poteri dell'amministratore
(tranne nominare rappresentanti), Comunicazioni in Home solo per gli
studenti, form che non si chiudono da soli mentre si scrive, modifica
delle regole esistenti e rimozione delle azioni messe per sbaglio.
Da pubblicare: `index.html`, `style.css`, `app.js`, `README.md` sul sito
e `firestore.rules` in Firebase Console.

Aggiornamento v17: nella lista Regole i rappresentanti vedono un piccolo
pulsante "Modifica" immediatamente a sinistra del punteggio; apre il form
con Salva e Annulla. Studenti e professoressa non vedono il pulsante.

Aggiornamento v18: bottoncino occhio Mostra/Nascondi su accesso,
registrazione e cambio password; da **Il tuo account** la password si
cambia scrivendo solo la nuova due volte (minimo 6 caratteri), senza
password vecchia. Se Firebase richiede un accesso recente, l'app lo
spiega e chiede di rientrare prima di riprovare.

Aggiornamento v24: da Persone si tocca una persona e si apre il suo
profilo con tutte le sue azioni, ottimizzato per telefono. Solo li'
amministratore e rappresentanti vedono Modifica ed Elimina su ogni
azione. La Cronologia serve solo per vedere le azioni, senza
pulsanti di modifica o eliminazione.

Aggiornamento v22: chat privata per ogni gruppo in Altro > Gruppi >
Chat del gruppo. Leggono e scrivono solo i membri del gruppo:
rappresentanti fuori dal gruppo e professoressa non la vedono, anche
nelle regole Firestore (raccolta groupMessages). Bolle animate,
vibrazione/suono ai nuovi messaggi, messaggi non letti sul pulsante,
eliminazione dei propri messaggi. Il rappresentante del gruppo puo'
cambiare il nome del gruppo. Le Comunicazioni in Home restano
separate: le scrivono i rappresentanti e le vedono tutti gli studenti.

Aggiornamento v21: i rappresentanti aggiungono azioni ai compagni
subito, senza consenso dell'altro rappresentante; se le aggiungono a
se stessi restano in attesa dell'altro rappresentante. I
rappresentanti modificano ed eliminano le azioni direttamente. Al
professore non si possono mettere azioni. In Altro, solo per gli
studenti, c'e' il pulsante App: download Android dal sito,
installazione iPhone/iPad da Safari e avviso "Nuova versione da
aggiornare" quando version.json segnala una versione piu' nuova.
L'APK Android 1.2 sta nel repository come classe-1b-punti.apk, cosi'
si scarica direttamente dall'app web. Le regole Firestore vanno
ripubblicate per azioni dirette e modifica azioni.

Aggiornamento v20: in Persone l'ordine e' alfabetico per cognome,
come il registro elettronico; il proprio profilo resta in alto solo
nella propria schermata. La presenza online sta in una raccolta
separata leggibile solo dagli studenti: gli studenti vedono anche se
la professoressa e' online, la professoressa non vede lo stato online
di nessuno. Le regole Firestore vanno ripubblicate per la raccolta
presence.

Aggiornamento v19: zoom bloccato (niente ingrandire/rimpicciolire con
pinch, doppio tocco, gesture Safari o rotella con Ctrl; scroll, tocchi,
form e foto restano normali) ed eliminazione account solo per
Simone/amministratore. Rappresentanti, studenti e professoressa non
eliminano account e dal profilo non si elimina il proprio account.
Resta solo la pulizia interna senza interfaccia di una registrazione
ancora in attesa/incompleta. Da pubblicare: `index.html`, `style.css`,
`app.js`, `README.md` sul sito e `firestore.rules` in Firebase Console.

Aggiornamento v25: in Persone tutti gli studenti possono toccare la
foto profilo di una persona per ingrandirla a tutto schermo e
chiuderla con la X o toccando fuori. Il professore non ha la sezione
Persone e non puo' aprire le foto ingrandite. Toccando il nome si
apre invece il profilo con le azioni.

Aggiornamento v26: Impostazioni notifiche facile da trovare in cima
ad Altro, con interruttore attiva/disattiva e notifica di prova.
Notifiche del dispositivo per azioni, approvazioni, comunicazioni,
richieste e chat di gruppo quando l'app e' in secondo piano.
Android 1.3 chiede il permesso notifiche e le mostra dal telefono.

Aggiornamento v27: tolto il vecchio pulsante Notifiche da Altro.
Resta un solo pulsante Notifiche, con interruttore migliorato,
elenco notifiche nella stessa pagina e, nella vecchia app Android,
pulsante diretto per scaricare la nuova app con le notifiche.

Aggiornamento v28: nel pulsante Notifiche in Altro torna la
campanellina come prima, senza scritta undefined. Testo piu' chiaro
per installare davvero la nuova app Android scaricata.

Aggiornamento v29: notifiche push Android come WhatsApp, anche ad
app chiusa, con Firebase Cloud Messaging. Il telefono registra il
proprio codice push in pushTokens solo se l'interruttore e' attivo;
un sender privato manda le notifiche di azioni, approvazioni,
comunicazioni, richieste e chat di gruppo.

Aggiornamento v30: ripristino versione leggera prima delle notifiche push, su richiesta di Simone. Database, account, gruppi e regole classe invariati.

Aggiornamento v31: un rappresentante non puo approvare, rifiutare, modificare o eliminare un'azione sul proprio comportamento; decide l'altro rappresentante. Regole Firebase aggiornate.
