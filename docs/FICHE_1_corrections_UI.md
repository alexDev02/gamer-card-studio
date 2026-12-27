# Fiche 1 : corrections UI et ergonomie

Branche : `fix/ui-retours`. Lire `docs/DECISIONS_V1.md` (prioritaire). Aucun changement du tirage.

| # | Constat | Attendu | Indications techniques |
| :-- | :-- | :-- | :-- |
| 1 | Carte « Régulier T4 » | « Le Régulier » / « The Regular » | Modifier seulement `title` de `regulier_t4` dans `packages/deck-core/locales/{fr,en}.json`. Ne pas renommer la clé. |
| 2 | « OVR 95 » passe à la ligne | En-tête sur une ligne, 5 cartes alignées | `.stats strong { white-space: nowrap; flex-shrink: 0 }`, `.stats span { min-width: 0 }`, `gap` sur `.stats`. |
| 3 | Pseudo du 2e joueur visible en Solo | Invisible et désactivé en Solo, vidé au retour en Solo | Cause : `label.field { display:flex }` annule l'attribut `hidden`. Ajouter `[hidden] { display: none !important; }` dans `main.css`, puis `rival.value = ""` en Solo. |
| 4 | E-mail parent visible sans opt-in | Visible seulement si la case est cochée, avec mention | Même cause que le point 3. Mention FR : « Utilisé uniquement pour vous envoyer le lien du PDF. » Ne pas annoncer d'e-mail de confirmation tant que `SEND_CONTRACT_CONFIRMATION=false`. |
| 5 | Champs sans `id` / `name` | Aucun avertissement d'autofill | `id` et `name` uniques sur tous les champs, cases comprises. Les `<label>` englobants suffisent (pas de React). |
| 6 | `house-01` affiché brut | Libellé lisible FR/EN | Ajouter `avatars` dans `apps/web/src/locales/ui.{fr,en}.json` (« Avatar 1 » à « Avatar 6 », provisoires). La valeur reste `house-0x`. |

## Critères d'acceptation
- `npm run typecheck && npm test` verts dans `deck-core` et `worker`, `npm run build` vert dans `web`.
- Navigateur, à 360 px et sur ordinateur : points 1 à 6 constatés, aucune erreur console.
- Aucun texte codé en dur.
