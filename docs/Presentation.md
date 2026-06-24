# Agents-KB — testi di presentazione

**Il punto, in breve:** strumenti come Cursor o Claude Code fanno bene il loro lavoro su un singolo task. Ma quando i task diventano tanti, su più progetti, in contemporanea, ti manca un posto dove vedere tutto insieme. Agents-KB è quel posto: una Kanban desktop dove gestisci progetti, lanci job in parallelo, metti in coda quelli che dipendono da altri e trasformi le issue di GitHub in lavoro concreto — con un click. Sullo **stesso repository** puoi usare **tanti worktree Git** (quanti ne servono: ogni job può lavorare nella sua cartella, senza incrociare i file con un altro branch in corso).

---

## Una frase (varianti)

- **A** Tutti i tuoi progetti in un'unica app, con la possibilità di far girare più agenti in parallelo e di mettere in coda i task che dipendono da altri.
- **B** Non è un nuovo agente: è il pannello di controllo che ti mostra cosa sta girando, cosa è in attesa e cosa puoi lanciare — su tutti i tuoi progetti.
- **C** Una Kanban dove ogni card è un job agente: lanci quanti ne vuoi, li metti in sequenza quando serve, e parti direttamente dalle issue di GitHub.
- **D** Cursor fa il lavoro, Agents-KB ti fa vedere tutto il lavoro insieme: parallelo, in coda, o da aprire partendo dal backlog.
- **E** Stesso progetto, più cartelle di lavoro: con i worktree Git puoi far girare in parallelo più branch senza che si pestino i piedi.

---

## Due righe al massimo (varianti)

**1**  
Hai già Cursor o Claude Code e funzionano bene. Il problema è quando i task sono dieci, i progetti sono tre e le finestre aperte non si contano più.  
Agents-KB li mette tutti su una board, con terminale integrato e stato che non si perde tra una sessione e l'altra.

**2**  
Puoi lanciare quanti job vuoi in parallelo — senza aprire dieci terminali o dieci istanze dell'IDE.  
E se un task deve partire solo dopo che un altro è finito, basta collegarlo: parte da solo quando è il momento.

**3**  
Le issue del tuo repo GitHub le vedi direttamente nell'app. Da lì crei un job con un click: titolo, contesto e riferimento al ticket già pronti sulla card.  
Meno copia-incolla, più tracciabilità.

**4**  
Non sostituisce niente di quello che usi già: ci si mette sopra.  
Un unico punto da cui scegli il progetto, vedi cosa è in corso e decidi cosa far partire dopo.

**5**  
Un solo repo, ma più lavori in parallelo su branch diversi? Con i **worktree** di Git ogni job può avere la sua directory: non c'è un tetto “ragionevole” al numero di worktree che gestisci sotto lo stesso progetto.  
Sulla Kanban vedi anche da quale worktree parte ogni card, così non confondi mai due filoni di lavoro.

---

## Un paragrafo (varianti)

**P1**  
Agents-KB è un'app desktop pensata per chi usa già agenti come Cursor o Claude Code e ha bisogno di gestirne il lavoro su scala. Hai tutti i progetti in un elenco e passi dall'uno all'altro con un click. Per ogni progetto puoi lanciare più job in parallelo — lo stesso risultato che oggi richiede tanti terminali aperti o tante finestre dell'IDE, ma da un'unica interfaccia. Sullo stesso repository puoi creare e usare **molti worktree Git** (directory separate per branch o linee di lavoro diverse): in pratica nessun limite artificiale al numero di worktree che vuoi tenere vivi sotto un progetto, e ogni job può essere legato al worktree giusto così due agenti non toccano gli stessi file per sbaglio. Quando un job deve aspettare che un altro finisca prima di partire, lo colleghi come dipendenza e si avvia da solo al momento giusto. Le issue di GitHub le consulti dall'app e le trasformi in job con un'azione, senza ricopiare nulla. Il tutto è organizzato su una Kanban con tre colonne (Planning, Development, Done) che ti dice al volo cosa è attivo, cosa è bloccato e cosa è chiuso.

**P2**  
In parole semplici: è una cabina di regia per il lavoro degli agenti. Più progetti, più job contemporanei, un terminale dentro l'app per seguire cosa succede. Sullo stesso progetto puoi aprire **tutti i worktree** che ti servono: ogni filone di lavoro ha la sua cartella Git e sulla board capisci subito quale card sta usando quale worktree. Se un task dipende da un altro, glielo dici e si mette in coda da solo. Se hai un backlog su GitHub, lo vedi nell'app e ci crei un job sopra senza cambiare finestra. Cursor resta il motore che fa il lavoro; Agents-KB è dove tieni d'occhio tutto il lavoro quando diventa tanto.

---

## Cosa trovi dentro l'app (panoramica completa)

### Progetti e workspace
Aggiungi quanti progetti vuoi e passi dall'uno all'altro dal selettore in alto. Ogni progetto ha un colore, un branch di default e impostazioni proprie che possono sovrascrivere quelle globali: provider AI, modello, livello di thinking, effort e permission mode. Puoi anche salvare prompt personalizzati a livello di progetto (ad esempio per la generazione dei commit o dei titoli dei job).

### Kanban e gestione dei job
La board è organizzata in tre colonne — **Planning, Development, Done** — con drag-and-drop tra le fasi. Ogni card mostra lo stato in tempo reale: in esecuzione, in attesa di input, plan pronto, completato, in errore, bloccato o in pausa. Puoi ordinare per data di creazione, completamento o titolo, cercare a testo pieno, filtrare per worktree, mostrare o nascondere gli archiviati. Ogni job si crea con un prompt (e anche immagini allegate), può saltare la fase di planning se preferisci, oppure mostrarti il piano prima di partire: lo accetti, lo rifiuti, lo modifichi con feedback, o cambi al volo modello ed effort.

### Ciclo di vita dei job
Una volta avviato, un job si può **mettere in pausa e riprendere**, si può **cancellare** prima della fine, si può **archiviare** a lavoro concluso o **eliminare** con rollback opzionale delle modifiche ai file. Ci sono regole automatiche per archiviazione e cancellazione dopo N giorni, così la board non si intasa. Dopo la conclusione puoi lanciare follow-up, rilanciare il job con nuove istruzioni, o fare **checkpoint restore** per riavvolgere le modifiche a uno step precedente (con redo se cambi idea) e vedere il diff prima di confermare.

### Parallelismo e dipendenze
Puoi far girare **tutti i job in parallelo che vuoi**, ognuno nel suo worktree. Quando un job deve partire solo dopo un altro, basta impostare la dipendenza scegliendo il gate: *plan-ready* (parte appena il piano del predecessore è pronto) oppure *completed* (parte solo a lavoro finito). Più job possono dipendere dallo stesso predecessore e partire insieme. Se un predecessore fallisce, puoi sbloccare manualmente la coda.

### Interazione con l'agente
Mentre un job gira puoi **guidarlo** con messaggi e immagini aggiuntivi (steering), rispondere a domande o richieste di permessi con testo o selezioni multiple, e vedere tutto lo stream — thinking, tool-use, tool-result, piani, errori — nel pannello di dettaglio del job, con markdown e syntax highlighting. Sono visibili il consumo di token per fase, l'uso della context window, la lista dei file modificati in tempo reale e i tempi di planning, development e pausa.

### Git: branch, commit, worktree
L'app riconosce i repo Git e mostra sempre branch corrente, file modificati e commit davanti all'upstream. Da UI puoi fare **commit** (con messaggi generati dall'AI in base a un prompt configurabile), **push**, creare ed eliminare branch, scartare modifiche su singoli file o su tutto, vedere il diff di staged e unstaged, sfogliare la cronologia con grafo. I **worktree** sono cittadini di prima classe: li crei, li riutilizzi, li colori, li sincronizzi con il branch del progetto, li potatura quando orfani, o li unisci al branch di destinazione (con auto-delete opzionale del worktree una volta mergiato). Ogni job, terminale e sessione agente è sempre legato a un worktree specifico, così due filoni di lavoro non si toccano mai.

### Issue GitHub
Dal pannello dedicato vedi le issue del repo collegato, le filtri per stato, le ordini per data, leggi titolo, body e commenti. Con un click crei un job che già include il contesto della issue nel prompt, con link diretto a GitHub per tracciabilità.

### Terminale integrato
Dentro l'app c'è un terminale xterm.js completo, con **più tab e split orizzontale** (divisore trascinabile). Ogni terminale è legato al progetto e al worktree corretto, persiste tra le sessioni, si apre e si chiude da menu contestuale, segue il tema chiaro/scuro e mostra l'output live — lo stesso che vedresti in un terminale esterno, ma senza uscire dall'app.

### Provider e modelli AI
Agents-KB parla con diversi provider (Claude Code, Cursor, Codex e altri): il catalogo modelli si aggiorna dinamicamente, la lista modelli di Cursor si rinfresca a intervalli configurabili, e puoi scegliere modello, thinking mode (adaptive/disabled) ed effort (low, medium, high, max) sia come default globale sia come override per progetto o per singolo job. Per ciascun provider configuri path personalizzati e vedi lo stato di autenticazione. Le **permission mode** (auto / skip-all / default) e i tool Claude consentiti sono impostabili per job e per progetto.

### Prompt e personalizzazioni
I prompt usati dall'app (generazione commit message, generazione titolo, rollback) sono tutti modificabili da UI, con override per progetto e import/export della configurazione. Anche le impostazioni complete dell'app si esportano e si importano su file.

### Preferenze, UI e accessibilità
Tema chiaro/scuro/sistema, densità UI (compact/normal/comfortable), lingua (italiano, inglese, spagnolo), toggle per notifiche desktop, visualizzazione token e context usage, scelta dell'editor preferito (Cursor o VS Code con path custom). Sidebar e pannelli sono ridimensionabili con larghezza che viene ricordata, i componenti hanno bottoni copia, rendering markdown, viewer immagini per gli allegati, diff viewer prima/dopo per le modifiche, dropdown di menzione per collegare job nei prompt.

### Menu nativo e scorciatoie
L'app ha un menu applicativo nativo (File, Edit, View, Help) e un set completo di **scorciatoie da tastiera**: nuovo job, impostazioni, toggle terminale e sidebar, switch rapido di terminali e tab (modifier + cifra). Le scorciatoie sono personalizzabili, esportabili e importabili, e i suggerimenti visibili in UI si possono nascondere.

### Persistenza e affidabilità
Progetti, job, log di streaming, terminali aperti, bozze di steer/follow-up/retry, configurazioni dei worktree: tutto viene salvato su disco (i log più grossi in uno store dedicato) e ritrovato com'era alla riapertura dell'app. Le impostazioni si scrivono in modo debounced per non appesantire il disco.

### Notifiche e aggiornamenti
Notifiche desktop per job completati, in errore o in attesa di input (disattivabili). L'app controlla gli aggiornamenti in automatico tramite Electron updater e mostra un dialog *What's New* con le note di rilascio, ricordandosi l'ultima versione vista.

### Account e supporto
In un pannello a parte trovi email dell'account, organizzazione, piano, numero di progetti e statistiche dei job, versione dell'app e link alla documentazione, al repository GitHub e alle linee guida di contribuzione.
