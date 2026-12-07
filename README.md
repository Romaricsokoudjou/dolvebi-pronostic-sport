# Dolvebi Pronostic Sport

Application web de pronostics sportifs : un combiné gratuit chaque jour, des combinés VIP payants, un historique permanent et des statistiques calculées à partir des résultats enregistrés.

- Hébergement : Cloudflare Workers (avec fichiers statiques)
- Base de données : Neon (PostgreSQL)
- Paiements : NotchPay (carte bancaire et Mobile Money) et NOWPayments (crypto)
- Accès VIP : abonnement de 30 USD pour 30 jours, donnant accès à tous les pronostics VIP
- Langues : français, anglais, espagnol, portugais

## Pages

| Adresse | Rôle |
| --- | --- |
| `/` | Présentation, pronostic gratuit du jour, VIP, historique récent, statistiques |
| `/historique` | Historique complet, filtres par type et par statut |
| `/admin` | Espace administrateur (publication, résultats, achats) |
| `/acces/<jeton>` | Lien personnel qui redonne l'accès VIP sur un autre appareil |

## Règles de fonctionnement

- Un pronostic n'apparaît sur le site qu'une fois **validé** et à son **heure de publication** (9h00 par défaut, heure de Douala). Il peut être préparé la veille.
- Gratuit : 2 à 3 matchs, cote totale d'au moins 5.00. VIP : 5 à 7 matchs (cote minimale réglable avec `vip_min_odds`, 0 = aucune). Ces règles sont vérifiées à la validation (valeurs modifiables dans la table `settings`).
- Un pronostic publié ne peut plus être supprimé ni repassé en brouillon : la base de données le refuse. L'historique reste complet, gagnants comme perdants.
- Le statut du combiné se calcule à partir des sélections : **Gagné** si toutes sont gagnantes (les sélections annulées sont ignorées), **Perdu** dès qu'une est perdante, **En cours** sinon. **Annulé** peut être forcé.
- Le contenu d'un VIP n'est jamais envoyé au navigateur sans abonnement actif. Les VIP des jours précédents sont visibles en entier dans l'historique.
- L'accès VIP est accordé seulement après confirmation du prestataire de paiement (vérification de signature et contrôle du statut).

## Installation

```bash
npm install
```

Créer la base : exécuter les fichiers de `migrations/` dans l'ordre sur la base Neon.

### Secrets (Cloudflare)

```bash
npx wrangler secret put DATABASE_URL          # chaîne de connexion Neon
npx wrangler secret put ADMIN_PASSWORD        # mot de passe de l'espace /admin
npx wrangler secret put SESSION_SECRET        # longue chaîne aléatoire
npx wrangler secret put API_TOKEN             # jeton pour l'API de publication
npx wrangler secret put NOTCHPAY_PUBLIC_KEY   # clé publique NotchPay
npx wrangler secret put NOTCHPAY_HASH_KEY     # clé de hachage des webhooks NotchPay
npx wrangler secret put NOWPAYMENTS_API_KEY   # clé API NOWPayments
npx wrangler secret put NOWPAYMENTS_IPN_SECRET # secret IPN NOWPayments
```

Un moyen de paiement n'apparaît sur le site que si ses clés sont présentes.

### Webhooks à déclarer chez les prestataires

- NotchPay : `https://<domaine>/webhooks/notchpay`
- NOWPayments : renseigné automatiquement à chaque facture (`/webhooks/nowpayments`)

### Développement et déploiement

```bash
npm run dev      # serveur local (secrets dans .dev.vars)
npm run check    # vérification TypeScript
npm run deploy   # mise en ligne sur Cloudflare
```

## API de publication

Authentification : en-tête `Authorization: Bearer <API_TOKEN>`.

- `GET /api/pronostics?date=AAAA-MM-JJ` : pronostics déjà saisis pour une journée.
- `POST /api/pronostics` : crée un pronostic (validé par défaut).

```json
{
  "kind": "free",
  "tip_date": "2026-12-08",
  "publish_time": "09:00",
  "title": "Combiné du jour",
  "analysis": "…",
  "selections": [
    { "sport": "football", "competition": "Ligue des champions", "home_team": "…", "away_team": "…",
      "kick_date": "2026-12-08", "kick_time": "21:00", "market": "1x2", "pick": "1", "odds": 2.1 }
  ]
}
```

Types de pari reconnus (traduits automatiquement) : `1x2`, `dc`, `btts`, `bttsou`, `ou`, `dnb`, `handicap`, `ht`, `corners`, `scorer`, `winner`, `sets`. Tout autre texte est affiché tel quel.

Telegram : https://t.me/dolvebipronosticsport
