# Référence API Roblox (staging uniquement)

Relevé du 26/12/2026. Sources : index de la documentation Creator Hub (liste des routes) et exemples tiers (formats).
**Aucun appel n'a été exécuté** : valider chaque réponse avec le script en fin de fiche.

## Familles d'API
- Domaines « web » (`users.`, `thumbnails.`, `friends.`, `badges.roblox.com`) : lectures publiques.
- Open Cloud (`apis.roblox.com/cloud/v2/...`) : clé API ou OAuth.

## Avatar
| Étape | Appel | Champs utiles |
| :-- | :-- | :-- |
| 1. Pseudo → ID | `POST https://users.roblox.com/v1/usernames/users` corps `{"usernames":["x"],"excludeBannedUsers":true}` | `data[0].id` (`data` vide = introuvable) |
| 2. Vignette | `GET https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds={id}&size=720x720&format=Png&isCircular=false` | `data[0].state`, `data[0].imageUrl` |
| 3. Image | `GET imageUrl` | octets PNG |

- `state` : `Completed`, `Pending`, `Blocked`. Utiliser seulement `Completed`.
- N'accepter que `https` sur un hôte finissant par `.rbxcdn.com`, sans suivre d'autre redirection.
- 720 px : la zone d'illustration (42 mm) demande environ 500 px à 300 DPI, 420 px ne suffit pas.
- Autres vues : `/v1/users/avatar` (plein pied), `/v1/users/avatar-bust`.

## Données publiques pouvant servir de « stats »
| Donnée | Route | Intérêt | Risque |
| :-- | :-- | :-- | :-- |
| Date de création | `users.roblox.com/v1/users/{id}` → `created` | Ancienneté, stable | Faible |
| Badges | `badges.roblox.com/v1/users/{id}/badges` (paginé) | Activité | Coûteux, facile à gonfler |
| Amis | `friends.roblox.com/v1/users/{id}/friends/count` | Popularité | Note des enfants sur leur réseau : exclure |
| Abonnés | `friends.roblox.com/v1/users/{id}/followers/count` | Popularité | Idem : exclure |
| Jeux créés | `games.roblox.com/v2/users/{id}/games` | Créateurs seulement | Peu pertinent |

Aucune de ces routes ne donne de performance de jeu (victoires, niveau, score).

## Règles d'intégration
- Appels depuis le Worker seulement, jamais de cookie Roblox.
- Timeout 2,5 s, 2 essais sur `Pending`, `429` et erreurs = repli `house-01`.
- Limites de débit : non confirmées par une source officielle.
- Ne stocker ni l'ID Roblox ni les données brutes au-delà de la commande.
- Licence : usage commercial non autorisé sans accord écrit, production désactivée.

## Script de vérification (Codespaces)
```bash
U=VOTRE_PSEUDO
curl -s -X POST https://users.roblox.com/v1/usernames/users -H 'content-type: application/json' -d "{\"usernames\":[\"$U\"],\"excludeBannedUsers\":true}"; echo
ID=ID_AFFICHE
curl -s "https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=$ID&size=720x720&format=Png&isCircular=false"; echo
curl -s "https://users.roblox.com/v1/users/$ID"; echo
curl -s "https://badges.roblox.com/v1/users/$ID/badges?limit=10"; echo
```
