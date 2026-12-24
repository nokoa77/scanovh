# ScanOVH

Application macOS native en SwiftUI qui recherche les serveurs OVHcloud ECO avec **8 cœurs / 16 threads** disponibles en France.

## Fonctionnement

Au lancement d’un scan, l’application :

1. Lit les cartes de `https://eco.ovhcloud.com/fr/`.
2. Sélectionne les offres `8 c / 16 t`.
3. Interroge l’API publique utilisée par les pages de configuration pour Gravelines, Roubaix, Strasbourg et Paris.
4. Vérifie également la quantité commandable pour chaque configuration.
5. Affiche uniquement les offres avec une commande directe possible.

Les statuts `out-of-stock`, `out-of-stock-preorder-allowed`, `unavailable`, `comingSoon` et `unknown` sont exclus. Les offres avec rappel ou précommande ne sont donc pas affichées comme disponibles.

## Prérequis

- macOS 13 ou supérieur
- Xcode 15 ou supérieur avec les Swift Command Line Tools

## Lancer l’application

```bash
swift run ScanOVH
```

Vous pouvez aussi ouvrir `Package.swift` dans Xcode.

## Tests

```bash
swift test
```

L’application n’utilise aucun compte OVHcloud, ne stocke aucune donnée et n’effectue aucune commande.
