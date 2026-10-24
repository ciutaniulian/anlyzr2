# Raport inițial: completarea funcționalităților înainte de cheile API

Data: 20 octombrie 2026. Stare: plan propus, implementarea nu a început în această etapă.

## Obiectiv și criteriu de terminare

Completarea funcțiilor lipsă și a traseelor existente înainte de furnizarea cheilor pentru servicii. Fiecare funcție trebuie să aibă persistență, autorizare, API, interfață utilizabilă, tratarea erorilor și teste relevante. Unde este cazul, includem configurarea, migrarea datelor și expunerea coerentă în integrările AI. Un buton fără efect, o implementare numai demo sau un test care ocolește adaptorul real nu demonstrează terminarea.

Verificarea fără chei va folosi PostgreSQL, containere și servere de test controlate pentru răspunsurile furnizorilor. Nu vom prezenta aceste rezultate drept plăți, emailuri sau cercetare efectuate la furnizori reali. Cheile, DNS-ul, certificatele și infrastructura AWS rămân necesare pentru acceptanța externă ulterioară.

## Constatări actuale

- `PRODUCT.md` declară explicit lipsa trackingului open/click și a unui flux SWOT; echipele au doar proprietar și membri.
- `OutreachDeliveryAttemptService` și interfața de campanie închid livrările incerte fără retrimitere. Comentariile despre retry nu constituie dovada unei funcții complete de retrimitere.
- Webhookurile inbound, adaptoarele externe, relay-ul MCP și mecanismele pentru domenii există. Necesită evaluarea întregului traseu; nu trebuie reconstruite automat.
- `SqsBoardQueueConsumer.poll()` nu interpretează identificatorul sarcinii din corpul mesajului și apelează `worker.processOne()`. Trebuie verificată semantica intenționată de notificare versus procesare pe run și confirmarea mesajelor, inclusiv în concurență. Este un punct de investigație, nu încă un diagnostic complet.
- Dovezile locale din 17 octombrie indică 367 teste frontend și 374 backend trecute. Nu au fost rerulate pentru acest raport și nu certifică modificări viitoare.

## Lucrările planificate

| Pachet | Ce voi face | Dovada cerută înainte de chei |
| --- | --- | --- |
| 1. Inventar și verificare inițială | Inventariez funcțiile din produs, ecrane, API, MCP și documentație; urmăresc acțiunile până la persistență. Rulez verificările actuale și consemnez problemele existente separat. | Matrice cu fiecare funcție, stare, lipsuri, teste și criteriu de acceptare; rezultate actuale, fără a folosi exclusiv rapoarte istorice. |
| 2. Retrimitere outreach | Adaug o acțiune explicită pentru livrările confirmate ca netrimise, cu istoric de încercări, protecție la dublu click/concurență și aceleași limite de expediere. Rezultatele incerte cer reconciliere; nu declanșează automat un al doilea email. | Eșec confirmat → retrimitere → rezultat salvat; timeout după acceptare, dublu click, acces străin și confirmare întârziată fără duplicări. |
| 3. Tracking open/click | Implementez opțiunea de tracking și afișarea metricilor: identificatori opaci, pixel, linkuri urmărite, evenimente persistate și agregare. Includ control explicit de activare și informarea necesară în produs; nu includ adrese sau conținut privat în URL-uri. Destinațiile linkurilor sunt salvate și validate la creare. | Activare/dezactivare reală, evenimente valide/invalide, izolare între conturi, limite și metrici fără dublări accidentale. Interfața precizează că scanerele și protecția email pot distorsiona deschiderile/clickurile; acestea nu devin automat dovezi de cerere reală. |
| 4. SWOT | Adaug un SWOT pe proiect: puncte forte, puncte slabe, oportunități și amenințări; editare, salvare, legături cu dovezi și includere în export. Funcționează manual fără chei. Conținutul AI, dacă este cerut printr-un flux existent, păstrează proveniența și nu inventează dovezi. | Creare/editare/ștergere, reload/restart, acces între membri și refuz între conturi; SWOT accesibil din proiect și export coerent. |
| 5. Roluri și permisiuni | Extind echipele cu administrator și roluri personalizate pe o listă finită de permisiuni ale produsului. Proprietarul păstrează controlul asupra facturării, proprietății și operațiilor rezervate. Aplic permisiunile în backend, invitații, UI și accesul prin token/MCP, unde se aplică. | Matrice de autorizare verificată pentru fiecare rol; fără escaladare proprie, acces rezidual după revocare sau ocolirea restricțiilor prin API/MCP. Migrarea păstrează comportamentul membrilor existenți. |
| 6. Inbound și furnizori | Verific recepția răspunsurilor: semnătură, deduplicare, asociere cu mesajul/proiectul și afișare. Exercit adaptoarele existente de research, AI, email și Stripe prin servere controlate, inclusiv timeout, răspuns invalid, retry și webhook repetat. Completez lipsurile descoperite pe aceste trasee. | Cererile și răspunsurile trec prin adaptorul folosit de aplicație; rezultate persistate și erori recuperabile; fără afirmații de verificare live. |
| 7. Cozi și recuperare | Verific și corectez procesarea SQS, contractul cu workerul, confirmarea mesajelor, concurența și recuperarea după cădere. Verific și păstrarea rezultatelor și contabilizarea creditelor la reluarea boardului. | Mesaje repetate/invalide, două sarcini concurente, restart și eșec de provider fără pierderea lucrului sau taxare duplicată; teste ale contractului SQS fără cont AWS. |
| 8. MCP și clienți AI | Verific paritatea între instrumentele publicate, backend, bridge, manifestul Antigravity și contractul ChatGPT; documentez și verific traseul Claude. Completez operațiile necesare noilor funcții unde integrarea promite acces la ele. | Discovery, citire, scriere, erori, scope read-only, revocare și terminarea streamului prin serverul real local; contractele publicate corespund implementării. Acceptanța în fiecare aplicație externă se consemnează separat. |
| 9. Domenii și pregătire de operare | Verific ciclul DNS → pending → activare HTTPS → dezactivare, refuzul activării premature și concordanța cu infrastructura. Completez configurarea și verificările locale; verific backup/restaurare și revenirea la versiunea anterioară, cu atenție la migrații. | Probe locale pentru rutare și autorizare, validarea configurației infrastructurii și o procedură concretă pentru probele AWS. Certificatul public nu va fi declarat verificat fără infrastructura reală. |
| 10. Acceptanță finală | Rulez verificările frontend/backend, migrațiile pe PostgreSQL, parcursurile browser și probele containerelor. Actualizez documentația și graful după cod. | Matricea completă închisă pentru partea locală, rezultate păstrate, limitări externe enumerate individual și instrucțiuni pentru introducerea cheilor. |

## Ordinea de execuție

1. Inventar și rezultate inițiale; confirmarea exactă a contractelor și a zonelor afectate.
2. Livrări/retrimitere, inbound și tracking, reutilizând infrastructura existentă.
3. SWOT și roluri, fiecare cu traseul complet API–interfață–persistență.
4. Integrări AI, adaptoare, cozi și recuperare; verificarea permisiunilor prin toate punctele de acces.
5. Domenii, operare și acceptanță completă locală.

Pentru fiecare pachet: citesc implementarea și apelanții, fac cea mai mică schimbare care acoperă întregul comportament, verific riscurile relevante și consemnez rezultatul. Nu adaug biblioteci când mecanismele existente sunt suficiente. Problemele noi descoperite în funcțiile produsului intră în matrice și sunt rezolvate înainte de declararea completării.

## Livrabile

- Funcții implementate complet, cu migrații și configurare unde este necesar.
- Matrice de funcționalități și dovezi actuale pentru fiecare criteriu de acceptare.
- Teste relevante și raport final cu rezultatele, defectele rezolvate și limitele verificării.
- Ghid de activare: variabile necesare, configurarea webhookurilor și probele exacte după furnizarea cheilor.

## Limite și riscuri

Nu sunt necesare chei pentru dezvoltarea și verificarea locală de mai sus. Autentificarea conturilor externe, plata efectivă, livrarea reală, calitatea răspunsurilor AI și HTTPS în AWS nu pot fi demonstrate fără acces la acele servicii. Completarea codului și acceptanța la furnizori vor avea stări distincte.

Trackingul implică informare și opțiuni explicite și nu dovedește singur interesul unui om. Rolurile ating autorizarea întregii aplicații. Retrimiterea și cozile ating idempotenta și consumul de credite. Aceste zone necesită teste de comportament și concurență, nu doar verificări vizuale.

Nu se face deploy, nu se trimit emailuri reale și nu se efectuează plăți în etapa fără chei. Nu a fost modificat cod în pregătirea acestui raport.
