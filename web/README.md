# ScanOVH Web

Application web de monitoring des serveurs dedicated OVHcloud (eco.ovhcloud.com).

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

DEFAULT_REF_CORES=6
DEFAULT_REF_THREADS=12
DEFAULT_REF_RAM=32 Go
DEFAULT_REF_DISK=2x512 Go NVMe
DEFAULT_REF_CPU=Intel Xeon-E 2136 (3.3-4.5 GHz)
DEFAULT_REF_PRICE=42.76

DEFAULT_MIN_CORES=8
DEFAULT_MAX_PRICE=60
```

## API

- `GET /api/servers` - Liste des serveurs
- `POST /api/scan` - Lancer un scan
- `GET /api/config/reference` - Config reference
- `PUT /api/config/reference` - Modifier la config
- `GET /api/config/filters` - Filtres
- `PUT /api/config/filters` - Modifier les filtres
- `GET /health` - Health check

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

## License

MIT

## Auteur

nokoa77
