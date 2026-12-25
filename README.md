# ScanOVH

Repository contenant deux applications de monitoring des serveurs OVHcloud.

## Structure

```
scanovh/
├── macos/          # Application macOS native (Swift + SwiftUI)
│   ├── Package.swift
│   ├── Sources/
│   │   ├── ScanOVH/          # App SwiftUI
│   │   └── ScanOVHCore/      # Bibliothèque cœur
│   ├── Tests/
│   └── .github/workflows/    # CI macOS
└── web/            # Application web (Node.js + Docker)
    ├── src/                  # Code source Node.js
    ├── config/               # Configuration persistante
    ├── Dockerfile
    ├── docker-compose.yml
    ├── .env.example
    └── package.json
```

## Applications

### macOS (`macos/`)
Application native macOS développée en Swift + SwiftUI.
Scanne les serveurs OVHcloud 8c/16t disponibles en France.

```bash
cd macos
swift run ScanOVH
```

### Web (`web/`)
Application web avec interface de monitoring, scan planifié et notifications email.
Déployable avec Docker derrière un reverse proxy Nginx.

```bash
cd web
cp .env.example .env
# Éditer .env avec vos paramètres
docker-compose up -d --build
```

Accessible sur `http://localhost:4001`

## License

MIT

## Auteur

nokoa77
