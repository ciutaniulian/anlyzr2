# Anlyzr — pregătire pentru deployment privat

21 octombrie 2026. Implementare Codex, cu trei subagenți, pornind de la review-ul livrării Gemini și specificația privată acceptată.

## Ce este pregătit

Traseul curent este **EC2 + Docker Compose + PostgreSQL + Bedrock + SSM Parameter Store**, cu acces prin tunel AWS Session Manager pe `http://localhost:8088`. Nu necesită domeniu, chei AWS permanente în aplicație, Stripe, Tavily, OpenAI direct sau VPN extern.

Urmați [ghidul de deployment și operare](AWS_PRIVATE_TEST_GUIDE.md). Vechiul script Copilot este retras explicit pentru a evita pornirea accidentală a infrastructurii comerciale mai scumpe.

Au fost remediate problemele din [review-ul inițial](../output/codex-review-aws-private-20261021.md):

- Oprirea nu șterge volumele și refuză continuarea după backup eșuat. Restaurarea verifică checksumul, succesul tranzacției și istoricul migrațiilor.
- Secretele sunt păstrate la reinițializare, serializate literal și scrise atomic cu 0600. Rotația parolei bazei de date nu este simulată prin simpla schimbare în SSM.
- Cercetarea AWS folosește Responses/Web Search, cu surse provenite din citările furnizorului. Sinteza citată nu este prezentată ca text original preluat sau dovadă observată.
- Profilul privat refuză înregistrarea publică, recuperarea prin email, checkoutul, portalul și webhookurile de billing. Nu loghează tokenuri de invitație/resetare.
- Admiterea rulărilor și a apelurilor plătite folosește blocări persistente. Fallbackurile, răspunsurile invalide facturabile și consumurile necunoscute rămân contabilizate.
- Pauza persistentă acoperă cercetarea și următoarele sarcini ale workerului. Nu anulează retroactiv cererile deja trimise.
- Există firewall IMDS pentru separarea containerelor, identitate temporară, IAM restrâns, instalare systemd, repository-uri ECR și build/push ARM64 explicit.
- Crearea repetată a conturilor păstrează ID-ul, tratează sigur valorile SQL și cere parola ascuns.
- Schedulerul de backup primește configurația explicit. S3/ECR sunt reținute intenționat la dezafectare și trebuie inventariate separat pentru oprirea costurilor.

## Verificări locale executate

| Verificare | Rezultat și dovezi |
| --- | --- |
| Backend `mvn verify` | **478 teste, 0 eșecuri, 0 erori, 9 omise; BUILD SUCCESS.** [Log](../output/aws-private-backend-verify-20261021.log) |
| Frontend complet | **403 teste în 86 fișiere, toate trecute.** [Log](../output/aws-private-frontend-tests-20261021.log) |
| Settings/capabilități după ultima corecție de text | **16 teste trecute.** [Log](../output/aws-private-settings-tests-20261021.log) |
| TypeScript și lint | Trecute. [Typecheck](../output/aws-private-typecheck-20261021.log), [lint](../output/aws-private-lint-20261021.log) |
| Concurență PostgreSQL real | Două workspace-uri nu pot ocupa același ultim loc; două apeluri nu pot depăși ultima rezervare. Incluse în suita backend. |
| Stack privat Docker | Frontend, backend și PostgreSQL sănătoase, inclusiv după recreare. [Log](../output/aws-private-compose-smoke-20261021.log) |
| HTTP privat | Frontend/API funcționale; proiecte protejate; înregistrare 403; recuperare și webhookuri 503. [Log](../output/aws-private-http-smoke-20261021.log) |
| Autentificare și date | Login, creare proiect și regăsirea lui în PostgreSQL; un utilizator și un proiect păstrate după recreare. [Dovezi](../output/aws-private-authenticated-smoke-20261021.json) |
| MCP | Inițializare SSE autentificată prin Nginx; tokenul temporar a fost revocat. [Log](../output/aws-private-mcp-smoke-20261021.log) |
| Pauză persistentă | Cercetare refuzată 503 înainte de transport; **0 tentative AI înregistrate**. [Log](../output/aws-private-pause-smoke-20261021.log) |
| Scripturi + PostgreSQL real | Dump/restore cu date păstrate, cont repetat, apostrof, arhivă coruptă refuzată, cleanup, oprire fără ștergere, pause/resume. AWS a fost simulat. [Log](../output/aws-private-infra-scripts-20261021.log) |
| Dotenv | 3 teste, inclusiv parserul Compose real și caractere speciale. [Log](../output/aws-private-env-tests-20261021.log) |
| Inițializare SSM | Valori existente păstrate; erorile de permisiuni/scriere nu sunt raportate ca succes. AWS a fost simulat. [Log](../output/aws-private-parameters-tests-20261021.log) |
| CloudFormation | `cfn-lint` trecut fără erori sau avertismente. [Log](../output/aws-private-cloudformation-lint-20261021.log) |

Ambele imagini finale au fost construite și inspectate ca **linux/arm64**. Compilarea Java/React rulează pe platforma nativă a builderului, iar imaginile de execuție păstrează arhitectura serverului. [Backend ARM64](../output/aws-private-backend-arm64-nativebuild-20261021.log), [frontend ARM64](../output/aws-private-frontend-arm64-nativebuild-20261021.log). Emulatorul Docker Desktop a necesitat o repornire; încercările anterioare eșuate sunt păstrate separat în loguri.

Prima pornire ARM sub emulare a depășit verificarea de sănătate ([log](../output/aws-private-compose-arm64-20261021.log)). Proba suplimentară a trecut cu `-XX:TieredStopAtLevel=1` și o perioadă de inițializare extinsă, aplicate numai mediului temporar de test: [stack ARM sănătos](../output/aws-private-compose-arm64-emulator-20261021.log), [HTTP privat ARM](../output/aws-private-http-arm64-20261021.log). Acest rezultat confirmă execuția imaginilor, fără să demonstreze timpul de pornire sau performanța configurației normale pe EC2; verificarea pe server rămâne obligatorie. Stackul nativ AMD64 a fost verificat cu setările Java obișnuite.

Pe stackul ARM au trecut și [loginul, regăsirea proiectelor și revocarea cheii temporare](../output/aws-private-auth-arm64-20261021.log), respectiv [inițializarea MCP autentificată](../output/aws-private-mcp-arm64-20261021.log), fără apeluri AI.

La final, cele trei containere `codex-private-readiness` au fost oprite; Docker Desktop rămâne pornit. Mediul temporar conține un singur utilizator fictiv, un proiect și zero tentative AI. Ștergerea fixture-ului a fost refuzată de politica automată de execuție; volumul și fișierele temporare sunt păstrate. Niciun volum existent al aplicației nu a fost șters.

Cele 9 teste omise nu sunt prezentate ca trecute. Testele backend cu PostgreSQL/Testcontainers și testele de concurență au rulat efectiv; testele opționale rămân condiționate de propriile setări. Nu au fost introduse chei sau costuri AWS în aceste verificări.

## Ce rămâne pentru contul AWS real

Configurația este pregătită pentru un deployment controlat de proprietar. Înainte de accesul prietenilor trebuie închise porțile din ghid:

1. Instalarea/configurarea AWS CLI și Session Manager plugin, identitate temporară cu MFA, verificarea creditului, regiunii, costurilor și alertelor.
2. Crearea autorizată a stackului, publicarea imaginilor, verificarea bootstrapului și a accesului ECR/SSM.
3. Proba izolării IMDS pe EC2, inclusiv după restart Docker și reboot. Scriptul de verificare nu afișează tokenuri.
4. Câte un apel mic autorizat pentru board și Web Search, cu verificarea modelului, permisiunilor, citărilor și costului real.
5. Backup S3 real și restaurare separată, apoi politici individuale pentru testeri și verificarea izolării conturilor.

O invocare Web Search poate conține mai multe interogări interne: limita `max_tool_calls=1` nu este promisiunea unei singure interogări facturate. Limitele de apeluri și alertele AWS nu sunt un plafon monetar instantaneu garantat.

Nu s-au creat resurse AWS, nu s-au publicat imagini ECR și nu s-au executat apeluri AI plătite. Nu există încă un deployment online verificat.

## Graful proiectului

Actualizarea Graphify este AST-only, fără extragere semantică plătită. Parserul SQL lipsește, iar trei fișiere TSX existente au avertismente de extragere; acestea sunt limitări ale grafului, nu eșecuri ale compilării TypeScript. Dovezile se află în logurile `output/aws-private-graph-*-20261021.log`.
