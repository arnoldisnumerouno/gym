# Gym

PWA za treninge (Ciklus 1). React + Vite + vite-plugin-pwa, objavljeno na GitHub Pages.

- `src/program.json` generiran istom skriptom kao tab "Ciklus 1" u Google tablici.
- `apps-script/Code.gs` ide u Google tablicu (Extensions > Apps Script) i prima rezultate iz appa.
- Testovi: `node test/logic.test.mjs`, `node test/appsscript.test.mjs`, `node test/e2e.mjs` (uz `npx vite preview --port 4173`).

## Aaron (druga osoba)

- Profile > Person: Arnold ili Aaron. Svaka osoba ima svoj program, povijest i Sheet na istom mobitelu (Arnoldovi podaci ostaju pod `gym_v1`).
- Aaronov program se ucitava iz njegove tablice (tab "Program") preko `apps-script/Aaron.gs` (doGet). Rezultati idu u tab "Program" (Weight / Done / How it felt) i u tab "Log".
- `setupSheet()` u `Aaron.gs` se pokrene jednom iz editora: popuni nove vjezbe i "How to use".
- Testovi: `node test/aaron.test.mjs`, `node test/e2e-aaron.mjs` (uz `npx vite preview --port 4173`).
