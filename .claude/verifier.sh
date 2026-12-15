#!/usr/bin/env bash
# Vérification complète de Markodience : typage, règles de code, tests, construction du site.
# Même chaîne que .github/workflows/ci.yml. Aucun secret, aucune base réelle : le site se construit avec de fausses valeurs.
# Durée visée : moins de 5 minutes. Code de sortie 0 = tout est vert.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

étape() { printf '\n== %s ==\n' "$1"; }

if [ ! -d node_modules ]; then
  étape "Installation des dépendances"
  npm ci --no-audit --no-fund
fi

étape "Typage (tsc)"
npx tsc --noEmit

étape "Règles de code (eslint)"
npm run lint

étape "Tests (vitest)"
npm test

étape "Construction du site (next build, fausses variables)"
NEXT_PUBLIC_SUPABASE_URL=https://exemple.supabase.co \
NEXT_PUBLIC_SUPABASE_ANON_KEY=cle-factice \
NEXT_PUBLIC_APP_URL=https://exemple.test \
npm run build

printf '\nVERIFICATION OK\n'
