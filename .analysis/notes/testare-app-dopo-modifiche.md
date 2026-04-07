# Analisi: come testare l'app dopo le modifiche

## Oggetto dell'analisi

Guida **molto semplice** per chi ha modificato il codice di **Agents-KB** (app desktop Electron + React) e vuole capire **cosa fare per controllare che tutto compili e come provare l'app a mano**. Nel repo **non** c’è uno script `test` né test automatici in `package.json`.

## Frontend

- **Componenti / view**: codice UI in `src/renderer/` (React, Vite tramite electron-vite). Per vedere le modifiche “dal vivo” serve avviare l’app in sviluppo (vedi sotto).
- **Stato / dati**: store e hook nel renderer (es. `useKanbanStore`, ecc.); in demo si usano dati di esempio caricati dal processo main.
- **Servizi / API chiamate**: nessuna API web centrale per il flusso Kanban; molta logica passa da **IPC** verso il processo main (`preload`, handler in `src/main/`).
- **Note**: per smontare errori di tipo o import, il comando che più si avvicina a un “test automatico” è la **build di produzione** (`pnpm build`), che ricompila main, preload e renderer.

## Backend

- **API / route**: non c’è un server HTTP dell’app; il “backend” è il **processo main Electron** (`src/main/main.ts`, `ipc-handlers.ts`, gestione sessioni, git, terminale, ecc.).
- **Servizi / logica**: sessioni Claude, terminali (`node-pty`), persistenza con **electron-store**, integrazioni file/git nello stesso layer.
- **Integrazioni**: richiede **Claude Code** installato e autenticato per un uso reale end-to-end (vedi `README.md`).

## Database e migrazioni

- **Tabelle / entità**: nessun database SQL nel progetto; stato persistente tramite **electron-store** (file locali sul disco).
- **Migrazioni rilevanti**: **N/A** — non esiste una cartella `migrations/` classica.
- **Schema / vincoli**: eventuali cambi ai tipi condivisi in `src/shared/types.ts` vanno allineati a main e renderer; la build aiuta a scoprire errori TypeScript.

## Come testare, in pratica (in breve)

1. **Dipendenze** (solo se hai cambiato `package.json`): dalla root del repo, `pnpm install` (il progetto dichiara `packageManager: pnpm@9.15.4`; in CI si usa `pnpm`).
2. **Verifica che compili tutto** (come fa il workflow release dopo `pnpm install`):  
   `pnpm build`  
   Se finisce senza errori, main + preload + renderer sono stati compilati correttamente.
3. **Prova manuale in sviluppo**:  
   `pnpm start`  
   Si apre l’app in dev (hot reload sul renderer dove supportato). Percorri i flussi che hai toccato (board, job, git, terminale, impostazioni, ecc.).
4. **Opzionale — modalità demo**:  
   `pnpm demo` (`DEMO_MODE=true`)  
   Carica dati di esempio e in alcuni punti **evita scritture** su store/log (utile per esplorare l’UI senza sporcare lo stato reale). Vedi `src/main/demo-loader.ts` e riferimenti a `DEMO_MODE` in `store.ts` / `job-log-store.ts`.

**Cosa non c’è:** script `test`, Jest, Playwright nel `package.json` attuale — la “barra minima” automatizzata è **`pnpm build`**; il resto è **QA manuale** avviando l’app.

## Riferimenti ad altre analisi

- Nessun altro file presente in `.analysis/` al momento della redazione di questa nota.

## Conclusioni / prossimi passi

- Dopo ogni modifica rilevante: **`pnpm build`** prima di considerare il lavoro chiuso; poi **`pnpm start`** (o **`pnpm demo`**) per validare il comportamento visivo e i flussi IPC/main che hai cambiato.
- Per un test realistico con agenti: avere **Claude Code** pronto come da `README.md`.
