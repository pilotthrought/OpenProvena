# Guide d'installation OpenProvena sur Debian 12

## Prérequis

- Un serveur Debian 12 fraîchement installé
- Accès root ou sudo
- Un nom de domaine (recommandé)
- 4GB RAM minimum, 8GB recommandé
- 20GB d'espace disque disponible

## Étape 1 : Préparation du serveur

### Mise à jour du système

```bash
sudo apt update && sudo apt upgrade -y
```

### Installation des dépendances de base

```bash
sudo apt install -y \
    apt-transport-https \
    ca-certificates \
    curl \
    gnupg \
    lsb-release \
    git \
    ufw \
    fail2ban
```

## Étape 2 : Installation de Docker

### Ajout de la clé GPG de Docker

```bash
# Télécharger la clé GPG
curl -fsSL https://download.docker.com/linux/debian/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
```

### Ajout du dépôt Docker

```bash
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/debian $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list
```

### Installation de Docker Engine

```bash
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

### Vérification de l'installation

```bash
docker --version
docker compose version
```

## Étape 3 : Configuration de Docker

### Ajouter l'utilisateur au groupe docker

```bash
sudo usermod -aG docker $USER
# reconnectez-vous ou exécutez :
newgrp docker
```

### Configuration du daemon Docker

```bash
sudo nano /etc/docker/daemon.json
```

Ajoutez le contenu suivant :

```json
{
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  },
  "storage-driver": "overlay2"
}
```

Redémarrez Docker :

```bash
sudo systemctl restart docker
sudo systemctl enable docker
```

## Étape 4 : Installation d'OpenProvena

### Cloner le dépôt

```bash
cd ~
git clone https://github.com/pilotthrought/OpenProvena.git
cd OpenProvena
```

### Configuration de l'environnement

```bash
cp .env.example .env

# Génère la clé de signature des JWT (64 caractères hexadécimaux)
sed -i "s|^SECRET_KEY=.*|SECRET_KEY=$(openssl rand -hex 32)|" .env

nano .env
```

Ce fichier est injecté dans le conteneur backend (`env_file` du compose) :
il configure l'application, pas la topologie réseau.

```env
# OBLIGATOIRE : le backend refuse de démarrer sans une clé d'au moins
# 32 caractères. Laisser la valeur du dépôt permet de forger des JWT.
SECRET_KEY=<openssl rand -hex 32>
DEBUG=false

# CORS - ajoutez votre domaine
CORS_ORIGINS=http://localhost:3000,https://openprovena.org

# Identifiants des conteneurs (POSTGRES_*, NEO4J_PASSWORD). Sur une base déjà
# initialisée, les changer ici ne change pas le mot de passe stocké dans le
# volume : voir la note ci-dessous.
```

> `DATABASE_URL`, `REDIS_URL` et `NEO4J_URL` ne servent qu'en dehors de Docker.
> Sous Docker, le compose construit les URLs internes (`postgres`, `redis`,
> `neo4j`) à partir des variables `POSTGRES_*` et `NEO4J_*` : `localhost` dans
> le conteneur désignerait le conteneur lui-même.

> **Changer un mot de passe sur une base existante** ne suffit pas à modifier
> le volume. Exécutez d'abord la commande SQL/cypher correspondante :
>
> ```bash
> docker compose exec postgres psql -U postgres \
>   -c "ALTER USER postgres PASSWORD 'nouveau-mot-de-passe';"
> docker compose exec neo4j cypher-shell -u neo4j -p password \
>   "ALTER USER neo4j SET PASSWORD FROM 'password' TO 'nouveau'"
> ```
>
> Sinon le conteneur garde l'ancien mot de passe et le backend ne peut plus se
> connecter.

## Étape 5 : Démarrage des services

```bash
cd docker

# Construire et lancer tous les services
# --env-file ../.env : le fichier .env est à la racine du dépôt, pas dans docker/
docker compose --env-file ../.env up -d --build

# Vérifier le statut
docker compose ps
```

Tous les services devraient être "Up" :

```
NAME                    STATUS
openprovena-backend     Up
openprovena-celery     Up
openprovena-elasticsearch   Up
openprovena-frontend   Up
openprovena-grafana    Up
openprovena-neo4j      Up
openprovena-nginx      Up
openprovena-postgres    Up
openprovena-prometheus  Up
openprovena-redis      Up
```

## Étape 6 : Accès aux services

| Service | URL | Identifiants |
|---------|-----|--------------|
| Site web | http://localhost:3000 | - |
| API | http://localhost:8000/docs | - |
| Grafana | http://localhost:3030 | admin/admin |
| Neo4j | http://localhost:7474 | neo4j/password |
| Prometheus | http://localhost:9090 | - |

## Étape 7 : Configuration du pare-feu

```bash
# Configurer ufw
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow ssh
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 3000/tcp  # Frontend (dev seulement)
sudo ufw enable
sudo ufw status
```

## Étape 8 : SSL avec Let's Encrypt (Production)

Le certificat est géré **dans Docker** : nginx lit
`docker/certbot/conf/live/$DOMAIN/` et le service `certbot` renouvelle le
certificat automatiquement. Plus besoin de certbot sur l'hôte ni de redémarrer
nginx à la main.

### 1. Vérifier les prérequis DNS

```bash
# Les deux noms doivent pointer vers le serveur AVANT la demande de certificat
dig +short openprovena.org
dig +short www.openprovena.org
```

Les ports 80 et 443 doivent être accessibles depuis Internet (le challenge
ACME passe par HTTP sur le port 80).

### 2. Renseigner le domaine et l'e-mail

Dans `.env` :

```bash
DOMAIN=openprovena.org
CERTBOT_EMAIL=admin@openprovena.org
```

### 3. Obtenir le certificat

```bash
# Certificat de production (comportement par défaut)
CERTBOT_EMAIL=admin@openprovena.org ./docker/init-letsencrypt.sh

# Pour répéter les essais sans consommer le quota Let's Encrypt
STAGING=1 CERTBOT_EMAIL=admin@openprovena.org ./docker/init-letsencrypt.sh
```

Le script crée un certificat temporaire pour que nginx puisse démarrer, demande
le certificat réel via le challenge HTTP, puis recharge nginx.

> Un certificat **staging** est signé par une autorité de test : les navigateurs
> affichent « Votre connexion n'est pas privée ». Relancez toujours le script
> sans `STAGING=1` avant d'ouvrir le site au public, puis supprimez le
> certificat de test :
>
> ```bash
> rm -rf docker/certbot/conf/live/openprovena.org docker/certbot/conf/archive/openprovena.org
> CERTBOT_EMAIL=admin@openprovena.org ./docker/init-letsencrypt.sh
> ```

### 4. Vérifier

```bash
# Le certificat doit être valide et couvrir les deux noms
echo | openssl s_client -servername openprovena.org -connect openprovena.org:443 2>/dev/null \
  | openssl x509 -noout -subject -dates -ext subjectAltName
```

### Renouvellement automatique

Le service `certbot` de `docker-compose.yml` exécute `certbot renew` toutes les
12 h ; nginx recharge sa configuration toutes les 6 h. Aucun cron n'est requis.

```bash
# Forcer un renouvellement de test
docker compose -f docker/docker-compose.yml run --rm --entrypoint certbot certbot renew --dry-run
```

### Dépannage : « Votre connexion n'est pas privée »

| Cause | Vérification | Correction |
|---|---|---|
| Certificat expiré | `docker compose logs certbot` | `docker compose run --rm --entrypoint certbot certbot renew --force-renewal` puis `docker compose exec nginx nginx -s reload` |
| Challenge ACME inaccessible | `curl -I http://openprovena.org/.well-known/acme-challenge/test` | Vérifier que le port 80 est ouvert et que le DNS pointe bien vers le serveur |
| Certificat d'un autre domaine | `openssl s_client -connect openprovena.org:443` | Relancer `init-letsencrypt.sh` avec le bon `DOMAIN` |
| `www` non couvert | Le champ `subjectAltName` doit contenir `www.openprovena.org` | Ajouter `DOMAINS="openprovena.org www.openprovena.org"` puis relancer le script |
| Horloge serveur décalée | `timedatectl` | `sudo timedatectl set-ntp true` |
| Ancien certificat `-0001` | `ls docker/certbot/conf/live/` | Supprimer `live/*-0001` et relancer le script |
| Certificat de test (staging) | `openssl x509 -noout -issuer` affiche « Fake LE Intermediate » | Relancer sans `STAGING=1` (voir ci-dessus) |
| Chaîne incomplète | `openssl s_client -showcerts` ne renvoie qu'un seul certificat | nginx doit servir `fullchain.pem`, pas `cert.pem` |
| Proxy/CDN devant nginx | Un autre service répond sur le port 443 | Désactiver le proxy ou y installer le certificat |

## Étape 9 : Sauvegardes automatiques

### Configuration des sauvegardes

```bash
# Rendre le script exécutable
chmod +x backups/backup.sh

# Ajouter au cron (quotidien à 3h du matin)
crontab -e
# Ajoutez :
0 3 * * * /home/user/OpenProvena/backups/backup.sh daily >> /var/log/openprovena-backup.log 2>&1
```

### Vérification des sauvegardes

```bash
ls -la backups/daily/
```

## Étape 10 : Monitoring et maintenance

### Logs

```bash
# Voir tous les logs
docker-compose logs -f

# Logs d'un service spécifique
docker-compose logs -f backend

# Logs avec limite de temps
docker-compose logs --tail=100 backend
```

### Mise à jour de l'application

Le code est copié dans les images au build : un simple `up -d` ne prend pas en
compte les modifications. Il faut donc **reconstruire** les images concernées.

```bash
cd /home/user/OpenProvena

# 1. Sauvegarde avant toute mise à jour
./backups/backup.sh daily

# 2. Récupérer le code
git fetch origin
git status --short          # doit être vide, sinon commiter/stasher d'abord
git pull --ff-only origin main

# 3. Reconstruire et relancer (--env-file : le .env est à la racine)
cd docker
docker compose --env-file ../.env build --pull frontend backend
docker compose --env-file ../.env up -d

# 4. Recharger nginx si son template a changé (conf.d/*.template)
docker compose --env-file ../.env restart nginx

# 5. Vérifier
docker compose --env-file ../.env ps
curl -fsS https://openprovena.org/health && echo " API OK"
curl -fsSI https://openprovena.org | head -1
```

Un seul service peut être reconstruit si la modification le concerne uniquement
(`... build frontend`, `... build backend`).

**Renouvellement des certificats** : automatique (service `certbot`). Pour le
relancer à la main :

```bash
docker compose --env-file ../.env run --rm --entrypoint certbot certbot renew --dry-run
```

**Retour arrière** : revenir au commit précédent puis reconstruire.

```bash
git checkout <sha-precedent>
docker compose --env-file ../.env build frontend backend
docker compose --env-file ../.env up -d
```

### Vérification de la santé

```bash
# API
curl http://localhost:8000/health

# Frontend
curl -I http://localhost:3000
```

## Dépannage

### Le backend redémarre en boucle

```bash
docker compose --env-file ../.env logs --tail=40 backend
```

Si le message contient `SECRET_KEY n'est pas définie`, le `.env` n'a pas été
créé à la racine du dépôt ou la clé est vide :

```bash
grep '^SECRET_KEY=' /home/user/OpenProvena/.env
```

### Le site ne charge pas

```bash
# Vérifier les logs
docker-compose logs nginx

# Redémarrer nginx
docker-compose restart nginx
```

### Erreur de base de données

```bash
# Vérifier PostgreSQL
docker-compose logs postgres

# Se connecter à PostgreSQL
docker-compose exec postgres psql -U postgres -d openprovena
```

### Ports déjà utilisés

```bash
# Vérifier quel processus utilise le port
sudo lsof -i :3000
sudo lsof -i :8000

# Tuer le processus si nécessaire
sudo kill -9 <PID>
```

## Désinstallation

```bash
# Arrêter tous les services
docker-compose down

# Supprimer les volumes (ATTENTION : supprime les données)
docker-compose down -v

# Supprimer les images
docker-compose down --rmi all

# Revenir au répertoire parent et supprimer
cd ..
rm -rf OpenProvena
```

## Support

- **GitHub Issues** : https://github.com/pilotthrought/OpenProvena/issues
- **Reddit** : https://www.reddit.com/r/OpenProvena/
- **LinkedIn** : https://www.linkedin.com/company/openprovena/
