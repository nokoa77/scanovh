# ScanOVH

Application de monitoring des serveurs dedicated OVHcloud (eco.ovhcloud.com).

## Fonctionnalités

- Scan à la demande des serveurs dedicated OVHcloud
- Détection des serveurs disponibles ("cliquez ici pour commander")
- Filtrage par configuration (cœurs/threads, prix maximum)
- Support des variants RAM/disk avec prix distincts
- Scan continu automatique (toutes les 3h entre 9h et 18h)
- Notifications email pour les nouvelles offres
- Interface web responsive
- Configuration persistante
- Docker ready

## Prérequis

- Docker & Docker Compose
- Node.js 18+ (pour développement local)

## Installation rapide avec Docker

```bash
# Cloner le repository
git clone https://github.com/nokoa77/scanovh.git
cd scanovh

# Copier la configuration d'exemple
cp .env.example .env

# Éditer la configuration (SMTP, etc.)
nano .env

# Builder et démarrer
docker-compose up -d --build
```

L'application sera accessible sur `http://localhost:4001`

## Configuration

### Variables d'environnement (.env)

```bash
# Serveur
PORT=4001

# Scan
SCAN_INTERVAL_HOURS=3
SCAN_START_HOUR=9
SCAN_END_HOUR=18

# SMTP (pour les notifications email)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=votre-email@gmail.com
SMTP_PASS=votre-mot-de-passe-app
SMTP_FROM=scanovh@example.com

# Notifications
NOTIFICATION_EMAIL=votre-email@gmail.com
ENABLE_EMAIL_NOTIFICATIONS=true

# Configuration de référence par défaut
DEFAULT_REF_CORES=6
DEFAULT_REF_THREADS=12
DEFAULT_REF_RAM=32 Go
DEFAULT_REF_DISK=2x512 Go NVMe
DEFAULT_REF_CPU=Intel Xeon-E 2136 (3.3-4.5 GHz)
DEFAULT_REF_PRICE=42.76

# Filtres par défaut
DEFAULT_MIN_CORES=8
DEFAULT_MAX_PRICE=60
```

### Configuration Gmail SMTP

Pour Gmail, vous devez créer un "Mot de passe d'application":
1. Activer la validation en 2 étapes
2. Aller dans les paramètres du compte Google
3. Sécurité > Mots de passe des applications
4. Générer un mot de passe pour "Mail"

## Utilisation

### Interface web

Accédez à `http://localhost:4001` pour:
- Voir les serveurs disponibles
- Lancer un scan manuel
- Configurer les filtres
- Voir l'historique des scans

### API

- `GET /api/servers` - Liste des serveurs scannés
- `POST /api/scan` - Lancer un scan manuel
- `GET /api/config/reference` - Configuration de référence
- `PUT /api/config/reference` - Modifier la configuration de référence
- `GET /api/config/filters` - Filtres actuels
- `PUT /api/config/filters` - Modifier les filtres
- `GET /api/status` - Statut du service
- `GET /health` - Health check

### Scan planifié

L'application scan automatiquement:
- Toutes les 3 heures
- Entre 9h et 18h
- Tous les jours

Les nouvelle offres déclenchent une notification email si configuré.

## Architecture

```
scanovh/
├── src/
│   ├── server.js      # Serveur Express + routes API
│   ├── scanner.js     # Scrapeur OVHcloud
│   ├── config.js      # Gestion de la configuration
│   └── mailer.js      # Service d'email
├── config/            # Fichiers de configuration persistants
├── public/            # Fichiers statics (optionnel)
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

## Reverse Proxy (Nginx)

Exemple de configuration Nginx:

```nginx
server {
    listen 80;
    server_name scanovh.votredomaine.com;

    location / {
        proxy_pass http://localhost:4001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Développement local

```bash
# Installer les dépendances
npm install

# Copier la configuration
cp .env.example .env

# Démarrer en mode développement
npm run dev
```

## License

MIT

## Auteur

nokoa77
