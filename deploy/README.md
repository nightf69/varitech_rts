# Déploiement sur jeu.lobsternation.org

Le jeu est un site statique : on publie le dossier `public/`.

1. DNS : un enregistrement A (et AAAA si IPv6) `jeu` vers l'IP du VPS.
2. Une seule fois sur le VPS : installer Caddy (https://caddyserver.com/docs/install), copier `deploy/Caddyfile` dans `/etc/caddy/Caddyfile`, puis `sudo systemctl reload caddy`. Caddy obtient le certificat HTTPS tout seul. Les ports 80 et 443 doivent être ouverts.
3. À chaque mise en ligne, depuis votre machine :

```bash
./deploy/deploy.sh utilisateur@jeu.lobsternation.org
```
