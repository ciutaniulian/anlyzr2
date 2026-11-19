# Anlyzr — test privat AWS

Acesta este traseul recomandat pentru proprietar și câțiva invitați: o singură instanță EC2 ARM64, Docker Compose, PostgreSQL local persistent, Bedrock și SSM Parameter Store. Fără domeniu, ALB, NAT Gateway, RDS, Stripe sau furnizor VPN extern. Configurațiile Copilot vechi nu sunt traseul de test.

**Stare:** configurația și scripturile au verificări locale; acest document nu confirmă deploymentul real, eligibilitatea creditelor, accesul la modele, izolarea IMDS pe EC2 sau un backup S3 restaurat real. Porțile de verificare de la final trebuie închise înainte de accesul prietenilor.

## 1. Buget înainte de resurse

Regiunea standardizată este `eu-central-1` (cu cercetarea web Bedrock Mantle rutată spre `us-east-1`, unde serviciul Mantle este disponibil). Verificați în cont expirarea și serviciile acoperite de cei 100 USD, resursele existente, accesul la modelele alese și prețurile regionale. În AWS Pricing Calculator introduceți:

- 730 ore EC2 `t4g.medium` (2 vCPU, 4 GB), inclusiv eventualele credite CPU Unlimited;
- 30 GB EBS gp3 și un IPv4 public facturat separat;
- ECR, S3, transfer, cereri, eventualele loguri și Bedrock;
- generarea pentru toate rolurile plus cercetarea web (model și operații web distincte).

Nu există încă un cost observat per validare în AWS. Nu transformați o estimare de tokeni în consum măsurat. Configurați alerte AWS Budgets la praguri mici înainte de test; alertele nu opresc instantaneu factura. Oprirea EC2 nu elimină costul discurilor sau al stocării. Documentație: [EC2](https://aws.amazon.com/ec2/pricing/), [VPC IPv4](https://aws.amazon.com/vpc/pricing/), [Bedrock](https://aws.amazon.com/bedrock/pricing/).

## 2. Acces exclusiv prin AWS Session Manager

Security Group-ul nu are reguli inbound. Numai frontendul este publicat pe `127.0.0.1:80` pe server; backendul și PostgreSQL nu au porturi publicate.

Fiecare tester instalează AWS CLI și Session Manager plugin, folosește o identitate individuală cu credențiale temporare (preferabil IAM Identity Center) și primește permisiuni minime pentru:
- `ssm:StartSession` pe instanța de test și documentul `AWS-StartPortForwardingSession`;
- numai reluarea și închiderea propriilor sesiuni;
- fără shell, Run Command, acces SSM la parametri sau acces Bedrock direct.

Nu distribuiți contul root, chei AWS permanente sau profilul de administrator. Pentru primul test proprietarul poate folosi identitatea sa; înainte de invitați verificați efectiv politica lor restrânsă.

Punct de pornire: `infra/ssm-tester-policy.example.json`, cu contul și instanța înlocuite explicit, atașat unei identități fără alte politici mai largi. Controlul propriilor sesiuni folosește tagurile AWS pentru identități federate; validarea cu identitatea reală rămâne obligatorie. Verificați că shell-ul implicit, alte documente, alte instanțe și citirea parametrilor sunt refuzate. Documentul standard permite alegerea portului local al serverului, dar numai frontendul este publicat pe loopback; nu adăugați alte servicii acolo fără revizuirea accesului. [Exemple AWS de control al sesiunilor](https://docs.aws.amazon.com/systems-manager/latest/userguide/getting-started-restrict-access-examples.html)

Pe calculatorul fiecărui tester:
```powershell
aws sso login --profile anlyzr-tester
aws ssm start-session --target i-REPLACE --document-name AWS-StartPortForwardingSession --parameters '{"portNumber":["80"],"localPortNumber":["8088"]}' --region eu-central-1 --profile anlyzr-tester
```

Păstrați sesiunea deschisă; accesați `http://localhost:8088`. HTTP există numai pe loopback și în tunelul SSM criptat și autentificat, nu pe internetul public. Nu adăugați reguli inbound pentru a-l „repara”. Nu partajați portul local pe rețea. Testați că pluginul/MCP acceptă explicit originul local de încredere și SSE; folosiți endpointurile afișate/documentate de plugin, nu inventați rute. Orice client cloud care nu poate accesa calculatorul testerului prin loopback nu este compatibil cu acest traseu; nu există încă un URL SaaS public.

## 3. IAM și secrete

Template-ul `infra/cloudformation-ec2-test.yml` este unica sursă a politicilor IAM. Rolul instanței folosește credențiale temporare pentru:

- profilurile de inferență regionale Amazon Nova Lite și Nova Micro (`us.amazon.nova-*` sau `eu.amazon.nova-*` prin `RegionMap`);
- cercetare `openai.gpt-5.4` prin Bedrock Mantle, cu condiție de model;
- căutare și fetch din cache AWS; accesul web extern este interzis explicit;
- numai parametrii `/anlyzr/test/*`, decriptare KMS prin SSM și contextul acelor parametri;
- backupurile și artefactele din bucketul acestui stack; numai pull (`ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`, `ecr:BatchCheckLayerAvailability`) din cele două repository-uri ECR;
- publicare metrici operaționale (`Anlyzr/Operations`), alerte SNS și loguri CloudWatch cu retenție 30 zile.

Compatibilitatea model/regiune/API și politica de proiect Mantle trebuie confirmate cu un apel mic autorizat. Nu există o cheie OpenAI sau o cheie Bedrock permanentă.

Inițializați parametrii de pe calculatorul proprietarului:
```powershell
.\scripts\aws-provision-parameters.ps1 -Prefix /anlyzr/test -Region eu-central-1
```
Scriptul creează doar secretele lipsă, refuză erorile AWS și nu suprascrie parolele existente. Rotația DB necesită o procedură separată cu schimbarea parolei în PostgreSQL, nu rerularea inițializării.

Pe server, `aws-fetch-secrets.sh` preia valorile prin rol și scrie atomic `/opt/anlyzr/.env` cu 0600. Nu faceți `source .env`: acesta este un fișier Compose dotenv cu valori literale. Nu afișați `docker compose config`, inspectările de container sau fișierele de secrete în loguri/conversații.

Backendul are IP fix `172.30.77.10` în bridge-ul `br-anlyzr`. `aws-metadata-firewall.sh` blochează IMDS pentru toate containerele cu excepția backendului; toate containerele pierd NET_RAW, IMDSv2 este obligatoriu, endpointul IPv6 IMDS este dezactivat. Regula este reinstalată înainte de fiecare pornire Docker. Nu modificați subnetul/IP-ul fără actualizarea coordonată a firewallului și verificarea izolării. Conflictul cu alte rețele locale trebuie eliminat înainte de lansare.

## 4. Creare și deployment (numai după aprobarea costurilor)

Comenzile acestei secțiuni creează resurse sau stochează date taxabile. Nu au fost executate în verificarea locală.

Alegeți un VPC și un subnet public cu rută la Internet Gateway. Instanța primește IPv4 public pentru conexiuni outbound; SG-ul rămâne fără inbound. Nu este nevoie de NAT Gateway.

```powershell
aws cloudformation create-stack --stack-name anlyzr-test --template-body file://infra/cloudformation-ec2-test.yml --parameters ParameterKey=VpcId,ParameterValue=vpc-REPLACE ParameterKey=SubnetId,ParameterValue=subnet-REPLACE --capabilities CAPABILITY_IAM --region eu-central-1
aws cloudformation wait stack-create-complete --stack-name anlyzr-test --region eu-central-1
aws cloudformation describe-stacks --stack-name anlyzr-test --region eu-central-1 --query 'Stacks[0].Outputs'
```

Rolul nu are nume IAM explicit, deci CAPABILITY_IAM este suficient. Template-ul acceptă doar ARM64; AMI-ul și imaginile trebuie să se potrivească. ECR-urile și bucketul sunt create de stack. Notați outputurile instanță, bucket și URI-uri ECR.

Folosiți un tag nou, imutabil, la fiecare release:
```powershell
.\scripts\aws-build-push.ps1 -BackendRepository ACCOUNT.dkr.ecr.eu-central-1.amazonaws.com/anlyzr-test-backend -FrontendRepository ACCOUNT.dkr.ecr.eu-central-1.amazonaws.com/anlyzr-test-frontend -Tag test-RELEASE
```
Scriptul construiește și publică explicit `linux/arm64`. Revizuiți scanarea imaginilor; nu publicați imagini cu secrete.

Transferați numai artefactele de deployment, fără checkoutul privat, secrete sau builduri locale:
```powershell
tar -czf anlyzr-deployment.tgz docker-compose.aws-test.yml scripts/aws-compose.sh scripts/aws-deploy.sh scripts/aws-fetch-secrets.sh scripts/aws-render-env.py scripts/aws-metadata-firewall.sh scripts/aws-check-metadata-isolation.sh scripts/aws-install-host-services.sh scripts/aws-pause-ai.sh scripts/backup-postgres-s3.sh scripts/restore-postgres-s3.sh scripts/create-test-user.sh scripts/teardown-aws-test.sh
aws s3 cp anlyzr-deployment.tgz s3://BUCKET-OUTPUT/artifacts/anlyzr-deployment.tgz --sse AES256 --region eu-central-1
aws ssm start-session --target i-REPLACE --region eu-central-1
```

În sesiunea administrativă EC2 (numai proprietarul):
```bash
sudo cloud-init status --wait
sudo -i
aws s3 cp s3://BUCKET-OUTPUT/artifacts/anlyzr-deployment.tgz /tmp/anlyzr-deployment.tgz --region eu-central-1
tar -xzf /tmp/anlyzr-deployment.tgz -C /opt/anlyzr
# deployment.env conține numai setări fără secrete. Înlocuiți REPLACE_TAG cu tagul publicat.
sed -i 's/REPLACE_TAG/test-RELEASE/g' /opt/anlyzr/deployment.env
bash /opt/anlyzr/scripts/aws-install-host-services.sh
systemctl start anlyzr.service
systemctl start anlyzr-backup.timer
systemctl status anlyzr.service anlyzr-backup.timer
curl --fail http://127.0.0.1/
```

Instalarea de host se face înainte de prima pornire a aplicației. Serviciul aplică firewallul, preia secretele, autentifică ECR, descarcă imaginile și recreează containerele cu noile setări. Sistemul nu rulează cu profil `dev`.

Pentru un update, înlocuiți tagurile în `deployment.env`, apoi `systemctl restart anlyzr.service`. Pentru schimbări de secrete/configurație aceeași recreare este necesară; simplul `docker compose restart` nu schimbă variabilele. Păstrați tagul anterior și backupul pre-update. Rollbackul imaginii nu poate anula automat migrații DB incompatibile; restaurarea datelor se decide separat.

## 5. Conturi, email și limite

În profilul privat înregistrarea publică, billingul și fluxurile email sunt dezactivate. Nu folosiți console email, nu logați URL-uri de resetare. Stripe, SES și cheile externe nu sunt necesare. Emailul real și plățile necesită o etapă separată.

Pe server proprietarul creează sau actualizează contul:
```bash
bash /opt/anlyzr/scripts/create-test-user.sh friend@example.test "Alex Tester" 20
```
Parola este cerută ascuns prin stdin. Rerularea pentru același email păstrează ID-ul și actualizează parola/cota. Transmiteți credențialele printr-un canal privat.

Limitele implicite: 20 rulări per utilizator, 200 globale, 2 rulări concurente, plus 200 tentative AI globale și 2 apeluri AI concurente. Apelurile eșuate/fallback pot consuma cotă și bani. Limita de apeluri nu garantează un preț total fix.

Oprire imediată a apelurilor AI noi, persistentă în DB:
```bash
bash /opt/anlyzr/scripts/aws-pause-ai.sh pause
# Numai după verificare:
bash /opt/anlyzr/scripts/aws-pause-ai.sh resume
```
Cereri deja trimise furnizorului pot termina și pot fi facturate. Modificările limitelor de mediu necesită recreare; acest flag DB nu necesită restart.

Măsurare (de exemplu în psql local, fără datele/secretele utilizatorilor):
```sql
SELECT provider, model, status, usage_known, COUNT(*) AS attempts,
       SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
       SUM(tool_calls) AS tool_invocations
FROM ai_call_usage GROUP BY provider, model, status, usage_known;
```
`usage_known=false` înseamnă consum necunoscut, nu gratuit. Invocările tool nu garantează numărul exact de interogări web facturate. Reconciliați cu factura AWS și modelul folosit; tarifele configurate ale boardului nu estimează automat cercetarea Mantle.

## 6. Backup, restaurare și dezafectare

Timerul systemd execută backup la șase ore, cu EnvironmentFile explicit; nu depinde de mediul cron. `pg_dump -Fc` creează o arhivă coerentă, încărcată TLS în S3 cu AES256 și metadată SHA256, și publică metrica `BackupSuccess` în CloudWatch (`Anlyzr/Operations`) plus alertă SNS la eșec. Bucketul este privat, fără acces HTTP, cu Versioning și Object Lock (Governance 30 zile) și retenție 30 zile pentru backupuri. Verificați periodic `journalctl -u anlyzr-backup.service`; backupul eșuat nu reprezintă protecție.

```bash
systemctl start anlyzr-backup.service
bash /opt/anlyzr/scripts/restore-postgres-s3.sh "" verify
```

Restaurarea descarcă arhiva, verifică SHA256, restaurează tranzacțional într-o bază temporară unică și impune succes pg_restore, istoric Flyway fără erori și accesul la tabelele principale. Baza temporară și fișierele sunt curățate și la eroare. Este verificare de restaurabilitate, nu dovadă exhaustivă a corectitudinii tuturor datelor de business.

Modul `restore-live` cere cheia S3 completă, confirmare interactivă și oprește aplicația înainte de modificarea bazei; aplicația rămâne oprită pentru inspecție. Nu-l executați automat.

Oprire sigură:
```bash
bash /opt/anlyzr/scripts/teardown-aws-test.sh backup
```
Backupul eșuat oprește procedura. Scriptul nu șterge volume sau resurse. `stop-only` omite backupul explicit și păstrează datele. Pentru oprire persistentă a mediului folosiți și `systemctl disable --now anlyzr.service anlyzr-backup.timer`; oprirea instanței sau ștergerea stackului este o acțiune separată.

După backup final și restaurare verificate, proprietarul poate șterge stackul din calculatorul său. EC2 și discul său vor fi șterse; S3 și ECR sunt **reținute intenționat**. Identificați aceste resurse și descărcați datele necesare înainte de ștergerea lor separată. Verificați și parametrii SSM, snapshoturile, logurile și orice resurse anterioare. Nu presupuneți că delete-stack elimină toate costurile.

## 7. Porți obligatorii în contul real

Înainte de invitați:
- credit, cost regional, alerte și acceptarea costului unui test mic;
- bootstrap, arhitectură ARM64, pull ECR și identitate temporară;
- token IMDS obținut de backend, refuzat din frontend/PostgreSQL, inclusiv după reboot și restart Docker; nu afișați tokenurile sau credențialele;
- un apel real board și unul de cercetare: IAM/model/API, surse, consum și cost;
- blocarea accesului inbound și a înregistrării/emailurilor/plăților;
- două conturi separate, test web și plugin/MCP prin SSM;
- backup real S3 restaurat într-o bază separată;
- pause/resume și limite concurente;
- memoria/CPU/discul serverului în timpul unei analize și după o întrerupere.

Până atunci mediul este pregătit pentru verificare controlată de proprietar, nu declarat sigur sau gata pentru utilizatori.

Pentru proba IMDS pe EC2 folosiți `sudo bash /opt/anlyzr/scripts/aws-check-metadata-isolation.sh` înainte și după reboot. Scriptul verifică răspunsul backendului și refuzul cererilor PUT din namespace-urile frontendului/PostgreSQL; nu afișează tokenuri sau credențiale. Includeți acest fișier în arhiva artefactelor de deployment de mai sus.

Verificări HTTP fără apeluri AI, din calculatorul proprietarului prin tunel:
```powershell
node scripts/check-private-deployment.mjs http://localhost:8088
# Folosiți în mediu un token MCP temporar read-only; nu îl puneți în comandă/loguri.
node scripts/check-private-mcp.mjs http://localhost:8088
```
Revocați tokenul MCP după verificare. Aceste probe nu validează IAM/Bedrock sau backupul din contul AWS.

Teste locale reproductibile pentru scripturi: creați un container PostgreSQL 16 de unică folosință (user/db `test`, stocare tmpfs, fără porturi), montați repository-ul read-only la `/review`, instalați `python3` și `py3-bcrypt` în container, apoi rulați `ANLYZR_ISOLATED_SCRIPT_TEST=1 bash /review/scripts/tests/aws-private-scripts-test.sh`. Harness-ul șterge schema din baza `test`; nu îl rulați pe o bază existentă. Folosește AWS și transport Docker simulate, dar pg_dump/pg_restore și SQL reale. Pentru inițializarea secretelor: `pwsh -File scripts/tests/aws-provision-parameters-test.ps1` (AWS simulat).
