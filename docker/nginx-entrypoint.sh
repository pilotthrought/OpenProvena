#!/bin/sh
# Rendu du vhost puis démarrage de nginx.
#
# L'entrypoint de l'image (20-envsubst-on-templates.sh) ne s'exécute pas de
# façon fiable ici et échoue sans le signaler : nginx servait alors le
# default.conf de l'image, sans TLS et sans le challenge ACME, ce qui rendait
# toute émission de certificat impossible. Le rendu est donc fait ici, avec
# échec explicite si le template manque.
set -eu

: "${DOMAIN:?DOMAIN doit être défini (ex. openprovena.org)}"

template=/etc/nginx/templates/openprovena.conf.template
output=/etc/nginx/conf.d/openprovena.conf

[ -f "$template" ] || { echo "ERREUR: $template introuvable" >&2; exit 1; }

envsubst '${DOMAIN}' < "$template" > "$output"
[ -s "$output" ] || { echo "ERREUR: $output est vide" >&2; exit 1; }

# Sinon nginx répondrait sur le port 80 avec le vhost par défaut de l'image.
rm -f /etc/nginx/conf.d/default.conf

nginx -t

( while :; do sleep 6h & wait $!; nginx -s reload; done ) &

exec nginx -g 'daemon off;'
