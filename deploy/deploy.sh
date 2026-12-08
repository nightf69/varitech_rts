#!/usr/bin/env bash
# Publie public/ sur le VPS : ./deploy/deploy.sh utilisateur@jeu.lobsternation.org
set -euo pipefail
cible="${1:?usage: deploy.sh utilisateur@hote}"
racine=/var/www/jeu.lobsternation.org
cd "$(dirname "$0")/.."
ssh "$cible" "sudo mkdir -p $racine && sudo chown \$(id -u):\$(id -g) $racine"
rsync -az --delete public/ "$cible:$racine/"
echo "Publié dans $racine"
