# **Note de cadrage — Pivot *Gamer Pack Studio* (activités ludo-créatives personnalisées)**

## **1\. Positionnement & garde-fous**

* **Promesse produit** : kit d’activités imprimables (*Print & Play*) personnalisé à partir du pseudo Roblox (avatar récupéré \+ déclinaisons couleur / N\&B), pensé pour l’enfant (jeu, échange, collection) et rassurant pour le parent (calme, éducatif, zéro logistique).  
* **Mention marque / conformité** : formulation neutre type *« compatible avec l’avatar du pseudo renseigné »* — éviter toute mention laissant croire à un produit officiel ou licencié.  
* **Socle technique conservé** : monorepo existant (packages/deck-core, apps/worker, apps/web), checkout Stripe (managed\_payments: { enabled: false }), webhooks, stockage KV/R2 (draft:\*, refunded:\*, pdfKey), sur une nouvelle branche dédiée (ex. feat/activity-pack-v1).  
* **Principe de viralité** : nom de l’application \+ QR code discret sur les supports partageables (cartes d’échange, carte postale, marque-page) pointant vers une page d’accueil simple, jamais vers un écran technique.  
* **Personnalité cohérente (**persona**)** : reprise de l’identité générée par seed (ex. *Architecte du Chaos · 89*, *petitenzo3*, pouvoir *Construction éclair*, punchline *« Construit l’impensable en dix secondes. »*, stats Puissance 91, Vitesse 93, Charisme 9, avec décalages humoristiques assumés).

## **2\. Gamme & offres (escalier tarifaire)**

* **Pack Découverte (prix d’appel)** : coloriages jeux (orthographe, calcul mental, anglais) \+ 1 support viral (marque-page ou carte postale). Objectif : friction minimale, validation du tunnel et bouche-à-oreille.  
* **Pack Complet (offre cœur)** : l’ensemble des pages ci-dessous (page de garde incluse), avec ancrage de valeur clair.  
* **Packs Saisonniers & Bundles** : déclinaisons *Vacances*, *Halloween*, *Noël* (décors/cadres dédiés) \+ option multi-pseudos / fratrie à panier supérieur.

## **3\. Architecture des planches PDF (format A4, 100 % sans mise à l’échelle)**

Chaque page PDF suit un **en-tête standardisé** : Titre \+ description courte \+ bloc **« Comment utiliser »** (3 étapes max : imprimer à 100 %, découper/plier, assembler) \+ marges de sécurité.

| \# | Support / Planche | Contenu personnalisé | Mécanique & consignes | Viralité / Finition |
| :---- | :---- | :---- | :---- | :---- |
| 0 | **Page de garde** | Titre *« Kit coloriage de »*, avatar couleur (ou cadre N\&B en éco-encre), fiche express persona (titre, note, pouvoir, punchline, stats), sommaire à cocher, champs Prénom/Pseudo, Date/Mission, édition, badge *Mission du jour*, compteur *Cartes découpées* | Feuille d’ouverture A4, encart parent discret (temps estimé, ciseaux à bouts ronds) | Nom appli \+ QR discret \+ consigne 100 % |
| 1 | **Cartes à colorier** | Avatar en N\&B (contour net), bloc persona complet (titre, note, pseudo, pouvoir, punchline, stats) ou cadre vide | Découpe sur pointillés, coloriage libre | Nom appli \+ QR discret |
| 2 | **Cartes couleur** | Avatar en couleur, bloc persona complet (rareté/note, stats, punchline) | Prêtes à découper et échanger | Coins arrondis/repères \+ QR |
| 3 | **Coloriages jeux (2–3 p.)** | Avatar intégré dans décors/thèmes variés \+ accroche de mission issue de la persona | Phrases aléatoires \+ mini-jeux (orthographe, calcul mental, anglais) | Encart corrigés optionnel en fin de PDF |
| 4 | **Carte postale** | Visuel avatar \+ zone message ami(e) \+ adresse fictive/timbre | Pliage/découpe simple, envoi courrier ou remise en main | Mention appli \+ QR |
| 5 | **Marque-page** | Avatar \+ condensé persona (titre/note \+ **une** phrase humoristique aléatoire seedée) | Bande à découper (option plastification/sleeve) | QR discret en pied |
| 6 | **Bloc-notes** | Mini-pages avec signature légère (\<pseudo\> \+ clin d’œil *Construction éclair* en en-tête/pied) | Découpe \+ assemblage agrafe ou trombone | Ligne de coupe franche |
| 7 | **Boîte à cartes** | Rappel thème/saison \+ dimensions adaptées au deck | Languettes simples, pliage tolérant (sans découpe interne complexe) | Rappel du pack |

## **4\. Spécifications techniques (points d’ancrage)**

* **Contrat métier (**packages/deck-core**)** : remplacer/étendre le modèle actuel par un PackSpec typé (packId, tier, season, locale, seed, persona, pages\[\] incluant cover), tout en gardant preflight() et le calcul de hash/intégrité sans casser les commandes existantes.  
* **Pipeline avatar & N\&B (**apps/worker/src/avatar.ts **\+ nouveau module** lineart**)** : conserver le cache/fallback de l’avatar ; ajouter une passe de conversion N\&B à fort contraste (éviter les aplats gris boueux) \+ cadre d’intégration selon la planche.  
* **Moteur de jeux &** persona **déterministe** : génération de l’objet persona (titre, note, pouvoir, punchline, stats) et des exercices (orthographe, calcul mental, anglais) pilotée par seed (lié au draftId ou à la commande) pour garantir la reproductibilité au re-téléchargement et calibrer la difficulté par tranche d’âge.  
* **Fiabilisation PDF (**apps/worker/src/pdf.ts**)** : découper la génération par planche avant assemblage final, journaliser l’étape exacte en cas d’erreur, et renvoyer un statut explicite pour éliminer le blocage « préparation en cours » côté apps/web/src/pages/merci.ts.  
* **Parcours studio (**apps/web/src/pages/studio-a.ts**)** : sélection du pack/saison, aperçu représentatif des planches (page de garde incluse, pas uniquement la carte), bascule *Éco-encre* / *Couleurs*, puis checkout Stripe inchangé.

## **5\. Découpage de livraison (lots courts)**

1. **Lot A — Contrat & fiabilité** : schéma PackSpec (avec persona et cover), diagnostic/correction du pipeline PDF (merci.ts \+ logs d’étape).  
2. **Lot B — Cœur ludo-éducatif** : générateur seedé (persona \+ orthographe, calcul mental, anglais) \+ page de garde \+ 2–3 pages coloriages jeux \+ marque-page/carte postale.  
3. **Lot C — Cartes & boîte** : planches cartes N\&B/couleur \+ bloc-notes \+ boîte pliage tolérante \+ QR/mentions.  
4. **Lot D — Catalogue & saisons** : packs *Découverte / Complet*, thèmes *Vacances / Halloween / Noël*, vérification impression A4 100 %.

