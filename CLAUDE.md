\# CLAUDE.md — Gamer Card Studio

&nbsp;

\#\# 1\. Mission & stack imposée

\- \*\*Monorepo\*\* : \`packages/deck-core\` (TS pur), \`apps/web\` (Vite \+ TS \+ HTML/CSS), \`apps/worker\` (Cloudflare Workers \+ R2 \+ KV \+ Turnstile \+ Stripe).

\- \*\*Architecture\*\* : 0 base de données lourde, 0 compte joueur, 0 réseau social/messagerie.

\- \*\*Validation & i18n\*\* : Zod pour les schémas JSON ; dictionnaires \`locales/fr.json\` et \`locales/en.json\` partagés entre \`web\` et \`worker\`.

\- \*\*Documents de référence\*\* : lire \`docs/\` avant de coder (specs, charte tokens CSS, exemples JSON, contrats d’exécution).

&nbsp;

\#\# 2\. Interdictions absolues

\- \*\*Pas d’Angular\*\* ni de framework lourd côté \`apps/web\`.

\- \*\*Pas de marques protégées\*\* dans les noms, URLs, routes ou identifiants (garder \`/decks/studio-a\`, \`/decks/voxel\`, \`/upload\`, \`/score\`, \`/merci\`).

\- \*\*Pas d’URLs R2 brutes ou publiques\*\* : toujours passer par \`/api/download\` avec jeton signé à courte durée (24–72 h) et contrôle de remboursement.

\- \*\*Pas de parrainage complexe\*\*, ni formulaire d’envoi d’e-mails à des tiers sur \`/merci\`, ni boutons clignotants/pop-ups agressifs.

\- \*\*Pas de traduction automatique\*\* sur les textes libres saisis par l’utilisateur (\`customPunchline\` reste isolé).

\- \*\*Pas de modification hors lot\*\* ni de réécriture sauvage de fichiers existants sans justification.

&nbsp;

\#\# 3\. Règles métier & impression

\- \*\*Cartes\*\* : \`63,5 × 88,9 mm\`, \*bleed\* 3 mm, \*safe zone\* ≥ 3 mm, 300 DPI, raretés \*\*T1–T5\*\* (\`\#64748B\` → \`\#2563EB\` → \`\#7C3AED\` → \`\#D97706\` → dégradé prismatique \*Wildcard\*).

\- \*\*Score\*\* : fonction déterministe pure par \`(adapter\_id, player\_ref, scope, edition\_seed)\` garantissant au moins 1 carte \*Wildcard\* par \*seed\*.

\- \*\*Annexes V1\*\* : boîte pliante, planche QR \*Trade\* (6 gages), planche \*\*Édition Atelier\*\* (1 page A4, 4 cartes vierges, \*\*0 IA\*\*), guide parent.

\- \*\*Mentions légales\*\* : afficher en clair l’indépendance vis-à-vis des éditeurs de jeux et l’e-mail parental en \*\*opt-in explicite\*\*.

&nbsp;

\#\# 4\. Sécurité, webhooks & secrets

\- Toujours vérifier \`Stripe-Signature\` et l’idempotence dans \*\*KV\*\* (\`processed:{event.id}\`).

\- Gérer \`checkout.session.completed\` (génération R2 \+ e-mail opt-in) et \`charge.refunded\` (révocation KV/accès).

\- Protéger \`/api/checkout\` par \*rate limit\* Edge, Turnstile et \*preflight\* bloquant.

\- Ne jamais hardcoder de secrets ; utiliser \`wrangler.toml\` / variables d’environnement isolées (\`staging\` vs \`prod\`).

&nbsp;

\#\# 5\. Ordre d’exécution (3 lots stricts)

1\. \*\*Lot 1 — \`packages/deck-core\`\*\* : \`seed.ts\`, \`schemas.ts\`, \`preflight.ts\`, \`pdf-layout.ts\`, \`locales/\*.json\`, tests unitaires.

2\. \*\*Lot 2 — \`apps/web\`\*\* : \`/decks/studio-a\` (aperçu 5 cartes, \*foil\* sobre, filigrane, bloc résumé parent), \`/score\` (\*X-Ray\*), \`/merci\` (\*polling\*).

3\. \*\*Lot 3 — \`apps/worker\`\*\* : \`/api/checkout\`, \`/api/webhooks/stripe\`, \`/api/order-status\`, \`/api/download\`, \`/api/resend-link\`, \`wrangler.toml\`.

&nbsp;

\#\# 6\. Définition de fini (DoD) par lot

\- Build TS/Vite/Wrangler sans erreur ni \`any\` injustifié.

\- Tests unitaires passants sur \`seed.ts\` et \`preflight.ts\` (incluant débordements EN/DE/ES).

\- Vérification manuelle : aperçu filigrané, \*preflight\* bloquant, simulation webhook Stripe en local (\`stripe listen\`), révocation après remboursement.

\- Résumer à la fin : fichiers modifiés, hypothèses prises, points restant à valider.

&nbsp;