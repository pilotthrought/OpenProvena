#!/usr/bin/env bash
# ============================================================================
# OpenProvena - obtention initiale du certificat Let's Encrypt
#
#   CERTBOT_EMAIL=you@example.com ./docker/init-letsencrypt.sh
#
# Variables :
#   DOMAIN         domaine principal (défaut : openprovena.org)
#   DOMAINS        liste complète des noms du certificat (défaut : $DOMAIN www.$DOMAIN)
#   CERTBOT_EMAIL e-mail de contact (obligatoire)
#   STAGING        0 = production (défaut), 1 = environnement de test Let's Encrypt
#
# Le mode production est le défaut : un certificat de test est refusé par les
# navigateurs et affiche « connexion non privée ».
#
# À exécuter depuis la racine du dépôt, une seule fois. Le renouvellement est
# ensuite assuré automatiquement par le service `certbot` de docker-compose.
# ============================================================================
set -euo pipefail

cd "$(dirname "$0")"

DOMAIN="${DOMAIN:-openprovena.org}"
DOMAINS="${DOMAINS:-$DOMAIN www.$DOMAIN}"
EMAIL="${CERTBOT_EMAIL:-}"
STAGING="${STAGING:-0}"

# Exporter DOMAIN : docker compose doit voir la même valeur que le script,
# sinon le vhost généré par envsubst retombe sur le domaine par défaut.
export DOMAIN

if [ -z "$EMAIL" ]; then
  echo "ERREUR : définissez CERTBOT_EMAIL (ex. CERTBOT_EMAIL=you@example.com $0)" >&2
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  echo "ERREUR : docker compose est introuvable" >&2
  exit 1
fi

echo "### Domaine(s)      : $DOMAINS"
echo "### E-mail          : $EMAIL"
echo "### Staging         : $STAGING (1 = test, 0 = production)"

mkdir -p certbot/conf certbot/www

# 1. Certificat auto-signé temporaire : permet à nginx de démarrer avant que
#    le vrai certificat n'existe (sinon nginx refuse de démarrer).
if [ ! -e "certbot/conf/live/$DOMAIN/privkey.pem" ]; then
  echo "### Création d'un certificat temporaire..."
  mkdir -p "certbot/conf/live/$DOMAIN"
  openssl req -x509 -nodes -newkey rsa:2048 -days 1 \
    -keyout "certbot/conf/live/$DOMAIN/privkey.pem" \
    -out "certbot/conf/live/$DOMAIN/fullchain.pem" \
    -subj "/CN=$DOMAIN" >/dev/null 2>&1
  # chain.pem est requis par ssl_trusted_certificate
  cp "certbot/conf/live/$DOMAIN/fullchain.pem" "certbot/conf/live/$DOMAIN/chain.pem"
fi

# 2. Démarrage de nginx pour exposer /.well-known/acme-challenge/
echo "### Démarrage de nginx..."
$COMPOSE up -d nginx

# 3. Suppression du certificat temporaire
echo "### Suppression du certificat temporaire..."
rm -rf "certbot/conf/live/$DOMAIN" \
       "certbot/conf/archive/$DOMAIN" \
       "certbot/conf/renewal/$DOMAIN.conf"

# 4. Demande du vrai certificat
domain_args=""
for d in $DOMAINS; do
  domain_args="$domain_args -d $d"
done

staging_arg=""
if [ "$STAGING" != "0" ]; then
  staging_arg="--staging"
fi

echo "### Demande du certificat Let's Encrypt..."
# shellcheck disable=SC2086
$COMPOSE run --rm --entrypoint certbot certbot \
  certonly --webroot -w /var/www/certbot \
  $staging_arg \
  --email "$EMAIL" \
  --agree-tos \
  --no-eff-email \
  --force-renewal \
  $domain_args

# 5. Rechargement de nginx avec le vrai certificat
echo "### Rechargement de nginx..."
$COMPOSE exec nginx nginx -s reload

echo
echo "### Terminé."
if [ "$STAGING" != "0" ]; then
  echo "### Certificat de TEST installé (non reconnu par les navigateurs)."
  echo "### Relancez avec STAGING=0 une fois la configuration validée :"
  echo "###   STAGING=0 CERTBOT_EMAIL=$EMAIL ./docker/init-letsencrypt.sh"
fi
