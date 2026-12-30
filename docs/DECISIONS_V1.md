# Gamer Card Studio : décisions V1 (26/12/2026)

> En cas de conflit, ce fichier prime sur `CLAUDE.md`, le dossier, la charte, les exemples JSON et les contrats d'exécution.
> **[D]** = décidé par Alex. **[P]** = proposition à confirmer, codée en constante modifiable.

## 1. Renommage [D]

| Avant | Après |
| :--- | :--- |
| `/decks/blox`, `blox.html`, `blox.ts`, `blox-studio.css` | `/decks/studio-a`, `studio-a.html`, `studio-a.ts`, `studio-a.css` |
| `adapterId: "blox"` | `adapterId: "studio-a"` |
| « Studio Blox », « Forge ton deck Blox » | « Studio A », « Forge ton deck » |
| `AlexBlox_FR`, `LeaBlox_10` | `Alex_FR`, `Lea_10` |

Aucune occurrence de « Roblox » ou « Blox » dans le code, les textes, les assets et les métadonnées livrés.

## 2. Produit

- [D] Avatars maison uniquement. Aucun scraping, aucun upload en V1. `avatarSource: "house"`, `avatarRef` = identifiant d'un catalogue interne.
- [D] Tirage ludique pur, annoncé comme tel. Aucune statistique de jeu réelle.
- [P] Retirer le sélecteur « Périmètre du score » ; `scope` = `{ type: "edition", value: "v1" }`.
- [D] Composition : 1 héros, 3 gags, 1 Wildcard. Nouveau tirage illimité.
- [D] PDF 8,90 € TTC. Pack Duo 14,90 €.
- [P] 14,90 € TTC est le prix total des 2 decks (et non un supplément).

## 3. Tirage déterministe (Lot 1)

```ts
deckSeed = hex(SHA-256(JSON.stringify([ENGINE_VERSION, adapterId, playerRef, scopeType, scopeValue, editionSeed]))).slice(0, 32)
drawDeck(adapterId, deckSeed): Deck   // pure, indépendante de la locale
```

- `editionSeed` : au moins 64 bits aléatoires (`crypto.getRandomValues`), renouvelé à chaque « Nouveau tirage ».
- `playerRef` : pseudo normalisé (`trim`, NFKC, minuscules).
- Ordre des emplacements [P] : 1 héros, 2 à 4 gags distincts, 5 Wildcard.
- Banques : gags 1 à 5, héros 6 à 10, Wildcard 11 à 13 et 15.
- [P] « Synergie Fratrie » (14) est réservée au Duo : Wildcard du 2e deck. Supprimer `HERO_SIBLING_SYNERGY`.

Raretés et OVR [P] :

| Emplacement | Rareté (poids) | OVR |
| :--- | :--- | :--- |
| Héros | T3 (60), T4 (40) | T3 78–87, T4 88–94 |
| Gag | T1 (50), T2 (35), T3 (15) | T1 55–66, T2 67–77, T3 78–87 |
| Wildcard | T5 (100) | 95–99 |

`rig`, `vel`, `aura` = OVR ± 6, bornés à 1–100.

## 4. QR et `/score`

- URL : `{PUBLIC_BASE_URL}/score?v=1&a=studio-a&s={deckSeed}&c={1..5}&lang=fr`
- Jamais de pseudo dans l'URL.
- `/score` rappelle `drawDeck(a, s)`. Le moteur `v=1` reste disponible tant que des cartes imprimées existent.
- `baseUrl` est un paramètre : le domaine doit être acheté avant toute impression.

## 5. Commande (Lot 3)

- [D] PDF R2 et brouillon conservés 30 jours.
- [P] TTL du brouillon : 31 jours, pour couvrir le délai entre création et paiement.
- Jeton `/api/download` : 24 à 72 h, renouvelé par `/api/resend-link`.
- États : `processing | ready | failed | refunded`.
- `r2_key` retiré des métadonnées Stripe ; il se déduit : `orders/{session_id}/deck.pdf`. Ajouter `deck_seed`.
- KV `pi:{payment_intent}` → `session_id`.
- Traiter `checkout.session.completed` (si `payment_status === "paid"`) et `checkout.session.async_payment_succeeded`.
- [P] Révoquer sur remboursement total et sur `charge.dispute.created` ; un remboursement partiel ne révoque pas.
- Écrire `processed:{event.id}` après la prise en charge durable de la commande.

## 6. Consigne Claude Code : Lot 1 seul

```text
Lis docs/, dont DECISIONS_V1.md (prioritaire).
Implémente uniquement packages/deck-core : seed.ts, schemas.ts, preflight.ts,
pdf-layout.ts, locales/fr.json, locales/en.json et les tests vitest.
TS strict, noUncheckedIndexedAccess, aucun any, aucun enum, exports nommés.
Aucune dépendance DOM. Ne touche pas à apps/.
Tests attendus : même entrée = même deck ; composition 1/3/1 ; gags distincts ;
raretés et stats dans les bornes ; Synergie Fratrie absente en solo ;
parité des clés fr/en ; débordements via pseudo-localisation +15 % ;
aucune occurrence de "blox".
Mets à jour CLAUDE.md (§2 et §5) avec la route /decks/studio-a.
Termine par : fichiers modifiés, hypothèses, points à valider.
```

## Décisions validées : post-Lot 1 (`packages/deck-core`)

- **Marque & routes** : Abandon de « Blox » ; le studio s'appelle **Studio A**, route `/decks/studio-a` (0 scraping externe, avatars maison). La marque de l'application (*LootDeck*) est inchangée.
- **Prix & offres** : Kit PDF solo **8,90 € TTC** ; Pack Duo **14,90 € TTC** ; upsell POD futur **19,90 € TTC**.
- **Rétention** : PDF sur R2 conservé **30 jours** (720 h) ; brouillon conservé **31 jours** pour couvrir le délai avant paiement.
- **Pack Duo (`variant` / `&d=2`)** : Le 2e deck du Pack Duo utilise le paramètre `variant` dans `drawDeck()` et `&d=2` dans l’URL du QR `/score` afin de garantir la correspondance déterministe de la Wildcard « Synergie Fratrie ».
- **Nommage héros** : « Régulier T4 » est renommé **« Le Régulier » / « The Regular »** pour éviter toute incohérence avec un tirage en rareté T3.
- **Avatars provisoires** : `house-01` à `house-06` sont validés comme identifiants temporaires en attendant les assets finaux.
- **Gel du moteur v1** : `ENGINE_VERSION = 1` est figé par un test de référence sur un deck témoin (complété par des contrôles d'invariants sur 2 000 decks). Ne jamais écraser cette référence après impression ; toute évolution d’algorithme passera par un moteur `v2`.
- **Preflight & textes** : La mesure actuelle par nombre de caractères sera complétée par la largeur réelle de police au moment du rendu PDF (Lot 3). La boîte pliante (profondeur 4 mm) sera validée sur prototype papier avant POD.

## Dérogation : avatar externe en staging
- Résolution d'avatar Roblox autorisée en local et staging, pour test technique uniquement : paiements de test, aucun PDF diffusé ni vendu.
- Interdite en production tant qu'aucune licence écrite de Roblox n'est obtenue. La case de certification ne remplace pas cette licence.
- Le nom de la marque n'apparaît que dans la mention de certification et le module d'appel, jamais dans les routes, assets ou noms de produit.
- Le reste des décisions V1 (avatars maison en production) reste valable.

## Fiche 2 v5 (remplace les points contraires ci-dessus)
- Avatar Roblox et bonus : local et staging seulement ; `ROBLOX_AVATAR_ENABLED="false"` en production tant qu'aucune licence écrite n'est obtenue.
- La marque peut apparaître dans la confirmation des droits, les boutons d'avatar, les variables `ROBLOX_*`, le module d'appel et la valeur `avatarSource: "roblox"`.
- Moteur v2 (`DeckSpec` 1.3.0) : rareté et note globale tirées au sort ; le style de jeu et le bonus ne modifient que les 3 statistiques.
- Bonus (avatar Roblox seulement) : +1 par année d'ancienneté (max 4), +1 par tranche de 5 badges (max 2), porté par le QR (`b=`).
- Mention : « Notes ludiques, non officielles ».
- 20 avatars géométriques maison, 5 thèmes.

## Pivot activity pack (branche feat/activity-pack-v1)
- Produit : pack d'activités A4 (voir NOTE_PIVOT_ACTIVITY_PACK.md). Le studio de cartes est remplacé sur cette branche.
- Contrat `PackSpec` (`pack-1`) ; les brouillons `DeckSpec` restent générables.
- [P] Prix : Découverte 4,90 €, Complet 8,90 €, Saison 10,90 € (`PRICE_*_CENTS`).
- Avatar Roblox : staging uniquement tant qu'aucune licence écrite n'est obtenue.

## Kids Play Pack V3 (voir cahier-kids-play-pack-v3.docx)
- Marque : Kids Play Pack. « Charisme » devient « Aura ». `PackSpec` passe en `pack-2`.
- Couverture seule, carnet de suivi en page 2, 7 coloriages avec 1 mini-défi chacun, carte postale, marque-page.
- [P] Découverte : couverture, suivi, 3 coloriages, marque-page. Cartes et boîte : « bientôt » (Lot C).
- Décors originaux : aucun visuel tiers ni logo de marque.
