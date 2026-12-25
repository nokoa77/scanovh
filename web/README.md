# ScanOVH Web

Application web de monitoring des serveurs dedicated OVHcloud (eco.ovhcloud.com).

## Fonctionnalités

### Scan & Détection
- Scan à la demande des serveurs dedicated OVHcloud
- Détection des serveurs disponibles ("cliquez ici pour commander")
- Filtrage par configuration (cœurs/threads, prix maximum)
- Support des variants RAM/disk avec prix distincts
- Scan continu automatique (toutes les 3h entre 9h et 18h)

### Analyse comparative (v1.1)
- **Prix TTC** : affichage des prix TTC (TVA 20% incluse)
- **4 colonnes d'écart** par rapport à la config de référence :
  - Prix (%)
  - RAM (%)
  - Stockage total (%)
  - Vitesse CPU max (%)
- **Code couleur intelligent** :
  - 🟢 Vert = avantageux (moins cher ou meilleure spec)
  - 🔴 Rouge = désavantageux (plus cher ou spec inférieure)
  - ⚪ Gris = équivalent (±0.1%)
- Badges avec flèches directionnelles (▼ avantageux, ▲ désavantageux)
- Calculs par variante RAM/Disk

### Notifications & Interface
- Notifications email pour les nouvelles offres
- Interface web responsive avec tableau de bord
- Légende des couleurs d'écart
- Configuration persistante
- Docker ready

## Installation rapide avec Docker

```bash
cd web
cp .env.example .env
nano .env
docker-compose up -d --build
```

L'application sera accessible sur `http://localhost:4001`

## Configuration (.env)

```bash
PORT=4001
SCAN_INTERVAL_HOURS=3
SCAN_START_HOUR=9
SCAN_END_HOUR=18

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre-email@gmail.com
SMTP_PASS=votre-mot-de-passe-app
SMTP_FROM=scanovh@example.com

NOTIFICATION_EMAIL=votre-email@gmail.com
ENABLE_EMAIL_NOTIFICATIONS=true

# Configuration de référence (prix TTC)
DEFAULT_REF_CORES=6
DEFAULT_REF_THREADS=12
DEFAULT_REF_RAM=32 Go
DEFAULT_REF_DISK=2x512 Go NVMe
DEFAULT_REF_CPU=Intel Xeon-E 2136 (3.3-4.5 GHz)
DEFAULT_REF_PRICE=42.76 TTC

# Filtres de recherche
DEFAULT_MIN_CORES=8
DEFAULT_MAX_PRICE=60 TTC
```

## API

- `GET /api/servers` - Liste des serveurs avec écarts calculés
- `POST /api/scan` - Lancer un scan
- `GET /api/config/reference` - Config reference (prix TTC)
- `PUT /api/config/reference` - Modifier la config
- `GET /api/config/filters` - Filtres
- `PUT /api/config/filters` - Modifier les filtres
- `GET /health` - Health check

## Logique de calcul des écarts

| Métrique | Formule | Vert (avantageux) | Rouge (désavantageux) |
|----------|---------|-------------------|----------------------|
| Prix | (serveur - réf) / réf × 100 | Négatif (moins cher) | Positif (plus cher) |
| RAM | (serveur - réf) / réf × 100 | Positif (plus de RAM) | Négatif (moins de RAM) |
| Disk | (serveur - réf) / réf × 100 | Positif (plus de stockage) | Négatif (moins de stockage) |
| Vitesse | (serveur - réf) / réf × 100 | Positif (plus rapide) | Négatif (plus lent) |

Seuil de neutralité : ±0.1%

## Reverse Proxy Nginx

```nginx
server {
    listen 80;
    server_name scanovh.votredomaine.com;

    location / {
        proxy_pass http://localhost:4001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Structure du projet

```
scanovh/
├── macos/          # Application macOS Swift (existante)
└── web/            # Application web Node.js (nouvelle)
    ├── src/
    │   ├── server.js    # Serveur Express
    │   ├── scanner.js   # Web scraper OVHcloud
    │   ├── config.js    # Gestion configuration
    │   └── mailer.js    # Notifications email
    ├── Dockerfile
    ├── docker-compose.yml
    └── .env.example
```

## License

MIT

## Auteur

nokoa77
