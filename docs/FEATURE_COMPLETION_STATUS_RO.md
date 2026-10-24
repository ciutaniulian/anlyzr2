# Starea completării funcționalităților

Data: 20 octombrie 2026. Obiectivul general rămâne activ.
Plan: [FEATURE_COMPLETION_PLAN_RO.md](FEATURE_COMPLETION_PLAN_RO.md).

| Pachet din plan | Stare curentă | Ce mai trebuie demonstrat |
| --- | --- | --- |
| Inventar și verificare inițială | Inventar inițial al lipsurilor; 382 teste frontend au trecut înainte de modificările acestei etape. | Inventarul exhaustiv al traseelor și verificarea finală a întregului produs. |
| Retrimitere outreach | Implementată prin DB, serviciu, API și UI; cele 3 cazuri noi au trecut și pe PostgreSQL 16 real, fără skipuri. | Acceptanța finală împreună cu toate funcțiile. |
| Tracking email | Implementat opt-in pe campanie, cu tokenuri opace, destinații salvate, deduplicare și metrici; teste backend/frontend țintite trecute. | PostgreSQL, browser și acceptanță finală combinată; detalii în tracking-status.md. |
| SWOT | Implementat: V44, CRUD cu versiuni, UI în Diagnostic, legături cu dovezi, export Markdown și MCP. 5 cazuri integrate trecute pe PostgreSQL 16 real, fără skipuri. | Browser și acceptanță combinată după integrarea rolurilor. |
| Roluri extinse | Implementate: administrator, roluri personalizate, permisiuni verificate în API/MCP și controale UI adaptate; verificări țintite trecute. | PostgreSQL/browser și verificarea comună a autorizării. |
| Inbound și furnizori | Cod existent; auditul complet și testele adaptoarelor rămân deschise. | Trasee locale prin adaptoarele reale și servere controlate. |
| Cozi și recuperare | Procesare SQS pe run, confirmare după prelucrare durabilă, recuperare DB și corectarea reluării după anulare; teste de protocol și concurență trecute. | Acceptanță finală; livrarea reală SQS rămâne probă AWS separată. |
| MCP și clienți AI | SWOT prin MCP și Actions; contractul YAML și cel din Settings sunt identice. Pachet desktop OpenAI portabil cu bridge inclus și testat; ghidul și configuratorul au fost corectate conform documentației oficiale. | Acceptanță combinată și instalarea efectivă în clienți externi, delimitată de testele locale. |
| Domenii și operare | Mecanisme existente; auditul acestei etape nu este finalizat. | Ciclul complet local, configurarea și probele externe delimitate. |
| Acceptanță finală | Deschisă. | Toate criteriile planului, inclusiv testele complete după ultimele modificări. |

## Retrimitere: comportament implementat

- Acțiunea este separată de reconciliere și cere o confirmare în interfață.
- Backendul acceptă numai livrarea eșuată, confirmată explicit ca netrimisă, cu numărul curent al încercării și sub limita configurată.
- Datele vechi nu sunt presupuse automat ca fiind sigure pentru retrimitere. V43 inițializează confirmarea cu false.
- Blocarea proiectului și a livrării serializează cererile concurente. Numai una poate pune livrarea în coadă.
- Expedierea pornește după commit și folosește senderul existent. Rezervarea capacității orare, reverificarea conținutului aprobat și a destinatarului rămân în serviciul comun.
- Numărul încercărilor, rezervările și auditul sunt păstrate. Confirmările întârziate ale încercării vechi nu suprascriu starea nouă.
- Un mesaj modificat după eșec este refuzat înainte de expediere. Mesajele incerte nu se retrimit automat.

## Dovezi ale etapei

- Frontend inițial: 382/382 teste, 81 fișiere; au apărut avertismente React act și limitări jsdom pentru canvas/navigare. Nu reprezintă o probă de browser.
- Typecheck, lint și build au trecut după conectarea noii acțiuni.
- Frontend țintit: 10/10 teste în `ValidationView.delivery.test.tsx` și `httpProjectRoutes.test.ts`, inclusiv confirmare explicită și păstrarea erorii de retry.
- Frontend complet după modificare: 383/383 teste, 81 fișiere, zero teste eșuate; avertismentele act/jsdom rămân. Log: `../output/feature-completion-20261020/frontend-after-retry.log`.
- Backend țintit: 22 teste, zero eșecuri/erori/skipuri: `CampaignDispatchConcurrencyTest` (5), `CampaignDispatcherServiceTest` (14), `OutreachRetryIntegrationTest` (3). Log și XML: `../output/feature-completion-20261020/`.
- Browser Chromium: probe la 1440×950 și 390×844 pentru anulare, confirmare, trecerea în queued și încadrarea modalului. Fixture-ul folosește componenta reală și un callback local, fără expediere externă. Script și capturi: `../output/feature-completion-20261020/retry-browser.js`, `retry-1440.png`, `retry-390.png`.
- Testul PostgreSQL container a fost adăugat prin reutilizarea acelorași trei cazuri. Docker nu a fost disponibil la prima încercare; testele omise nu certifică migrarea sau concurența pe PostgreSQL. `PostgresCompatibilityTest` folosește H2 în mod de compatibilitate, în ciuda numelui, și nu închide acest criteriu.
- Compilarea în `backend/target` a întâlnit o blocare Windows a fișierelor mapate. Testele au fost rulate dintr-o copie izolată a surselor, fără oprirea proceselor existente.

## Limite

Nu au fost folosite chei API, nu s-au trimis emailuri reale și nu s-a făcut deploy. Implementarea generală nu este completă. Probele pe servicii externe vor rămâne explicit separate de acceptanța fără chei.

## SWOT și integrare MCP — rezultate intermediare actuale

- Frontend țintit: 7 teste trecute inițial; după controlul read-only și corectarea configuratorului ChatGPT, 26 teste trecute în cele trei fișiere țintite. Probe finale complete în curs.
- Backend integrat: 12 teste trecute (5 SWOT, 2 MCP Team, 5 MCP Truth), fără eșecuri/erori/skipuri, în `backend-swot-integrated/target/surefire-reports`.
- PostgreSQL 16 real: 5 teste SWOT și 3 retrimitere, fără eșecuri/erori/skipuri. Log: `swot-native-postgres.log`; XML: `backend-swot-native/target/surefire-reports`, în directorul de dovezi al etapei.
- SWOT verifică izolarea proiectului și a dovezii, păstrează statutul dovezii, refuză editări/ștergeri cu versiune veche, serializează editările simultane și păstrează auditul. Ștergerea dovezii elimină legătura, iar ștergerea proiectului curăță SWOT-ul.
- MCP verifică tokenul de scriere și permisiunile actuale; exportul include SWOT ca analiză a utilizatorului, fără a o prezenta drept dovadă verificată.
- Bridge-ul sursă și bundle-ul portabil au trecut aceeași probă stdio/SSE printr-un server controlat (2 teste). Pachetul este `plugins/anlyzr-openai`; ghidul citează documentația oficială consultată. Instalarea în aplicația ChatGPT nu a fost efectuată.
- `python scripts/validate-openapi-contract.py` a trecut după includerea CRUD SWOT și sincronizarea YAML-ului din Settings.

Dovezile subagenților sunt în `output/feature-completion-20261020/tracking-status.md`, `providers-queues-status.md` și raportul de roluri când acesta este finalizat. Nu sunt înlocuite probele externe cu rezultate simulate.
