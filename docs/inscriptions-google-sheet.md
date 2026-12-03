# Inscriptions → Google Sheet + e-mail au coach

À chaque inscription, l'app envoie une ligne (date, nom, e-mail, profil, source,
accord de recontact, rôle) à un petit script Google Apps Script attaché à une
Google Sheet. Le script ajoute la ligne à l'onglet « Inscriptions » et t'envoie
un e-mail. Gratuit, rien à installer côté app. Sans configuration, l'inscription
fonctionne normalement : rien n'est envoyé.

## 1. Créer la feuille et le script (5 min)

1. Crée une Google Sheet vide (ex. « Corpus Program — inscriptions »).
2. Menu **Extensions › Apps Script**. Remplace tout le contenu de `Code.gs` par le
   script ci-dessous, puis enregistre.
3. **Paramètres du projet** (roue dentée) › **Propriétés du script** › ajoute :
   - `SECRET` : une longue chaîne aléatoire (ex. résultat de `openssl rand -hex 24`) ;
   - `NOTIFY_EMAIL` (facultatif) : l'adresse qui reçoit les alertes (par défaut, ton compte Google).
4. **Déployer › Nouveau déploiement** › type **Application Web** :
   - *Exécuter en tant que* : **Moi** ;
   - *Qui a accès* : **Tout le monde** (l'app n'a pas de compte Google ; le `SECRET` protège l'accès).
   Autorise l'accès demandé (feuille + envoi d'e-mails), puis copie l'**URL de l'application Web**.

```javascript
const SHEET_NAME = "Inscriptions";
const HEADERS = ["Date", "Nom", "E-mail", "Profil", "Source", "Recontact", "Rôle"];

function doPost(e) {
  const props = PropertiesService.getScriptProperties();
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, error: "JSON invalide" });
  }
  if (!data.secret || data.secret !== props.getProperty("SECRET")) {
    return json({ ok: false, error: "secret invalide" });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADERS);
      sheet.setFrozenRows(1);
    }
    sheet.appendRow([
      new Date(data.date),
      safe(data.nom),
      safe(data.email),
      safe(data.profil),
      safe(data.source),
      safe(data.recontact),
      safe(data.role),
    ]);
  } finally {
    lock.releaseLock();
  }

  const to = props.getProperty("NOTIFY_EMAIL") || Session.getEffectiveUser().getEmail();
  const who = data.nom || data.email;
  MailApp.sendEmail(
    to,
    (data.test ? "[TEST] " : "") + "Nouvel inscrit Corpus Program : " + who,
    [
      "Nom : " + (data.nom || "—"),
      "E-mail : " + data.email,
      "Profil : " + data.profil,
      "Source : " + data.source,
      "Accord de recontact : " + data.recontact,
      "",
      "Feuille : " + SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    ].join("\n"),
  );
  return json({ ok: true });
}

// Un nom commençant par « = » serait lu comme une formule par Sheets.
function safe(v) {
  const s = String(v == null ? "" : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
```

## 2. Brancher l'app (Render)

Dans le service Render › **Environment**, ajoute :

- `SIGNUP_WEBHOOK_URL` = l'URL de l'application Web copiée à l'étape 1 ;
- `SIGNUP_WEBHOOK_SECRET` = exactement la même valeur que `SECRET`.

Enregistre (Render redéploie). Dans l'app : **Profil › Inscriptions** affiche
« Google Sheet branchée » ; clique **Envoyer une ligne de test** — une ligne
« TEST — à supprimer » apparaît dans la feuille et tu reçois l'e-mail.

## 3. Reprendre les inscrits existants

**Profil › Inscriptions › Exporter tous les inscrits (CSV)** donne les comptes
créés avant le branchement, avec les mêmes colonnes. Dans la feuille : **Fichier
› Importer › Importer** le CSV (séparateur « ; ») dans l'onglet « Inscriptions ».

## Notes

- Si tu modifies le script, **Déployer › Gérer les déploiements › Modifier ›
  Nouvelle version** : l'URL reste la même.
- Un échec d'envoi (feuille supprimée, secret changé) n'empêche jamais
  l'inscription ; il est écrit dans les journaux Render (`[inscription] …`).
- RGPD : le formulaire d'inscription indique que le nom et l'e-mail sont
  transmis au coach. L'accord de recontact marketing reste demandé à part
  (lien d'accès gratuit) et figure dans la colonne « Recontact ».
