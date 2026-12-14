# Site AKDITAL

## Lancer le site (avec l'espace administrateur)
1. Installer Node.js 18 ou plus récent (https://nodejs.org).
2. Dans ce dossier : `node server.js`
3. Au premier lancement, un **mot de passe administrateur** s'affiche dans le terminal (une seule fois, notez-le).
4. Site : http://localhost:3000 — Administration : http://localhost:3000/admin.html

## Administration
- Onglets **Rendez-vous** et **Candidatures**, pastille rouge = nouveaux messages.
- Chaque demande : appeler, écrire, télécharger le CV, marquer comme traité, supprimer. Recherche, filtre et export CSV (ouvrable dans Excel).
- Les données sont dans `data/` : sauvegardez ce dossier régulièrement.
- Changer le mot de passe : supprimez `data/config.json` (ou définissez `ADMIN_PASSWORD`) puis relancez.

## Mise en ligne
Hébergez ce dossier sur un serveur Node.js (VPS, Render, Railway…) derrière HTTPS. Variable utile : `PORT`.
Derrière un proxy, définissez aussi `TRUST_PROXY=1`. Sans serveur Node (hébergement statique), les formulaires ne peuvent pas envoyer : le visiteur est invité à appeler la clinique.
