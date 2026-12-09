"""Configuration commune aux tests."""

import os

# La configuration refuse de démarrer en production avec la SECRET_KEY du
# dépôt : les tests fournissent une clé dédiée avant tout import de l'app.
os.environ.setdefault(
    "SECRET_KEY", "test-only-secret-key-0123456789abcdef0123456789abcdef"
)
