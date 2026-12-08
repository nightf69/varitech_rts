# TriWing : Tête de pont

Jeu de stratégie en temps réel dans l'univers de TRIWING. La Citadelle s'est posée sur un astéroïde que la Nuée colonise. Le joueur bâtit une base, produit des appareils TriWing et doit détruire le Nid-mère avant que les vagues n'emportent la Citadelle.

Le jeu tourne dans un navigateur, sans étape de compilation : Three.js r170 en modules ES, fichiers statiques.

## Lancer le jeu

```bash
node serveur.mjs
```

Puis ouvrir http://localhost:7788. Il faut Node 18 ou plus récent, et rien d'autre.

Trois paramètres d'adresse existent. `?graine=12` change la carte. `?bot=1` laisse le joueur automatique jouer la partie. `?vitesse=2` accélère le jeu.

## Jouer

La partie se gagne en détruisant le Nid-mère, au nord-est de la carte. Elle se perd si la Citadelle tombe.

Le minerai vient de la Citadelle (2,5 par seconde) et des foreuses (5 par seconde chacune). Une foreuse ne se pose que sur un gisement, et seulement si un appareil en mode Titan se tient à côté. L'énergie vient de la Citadelle et des réacteurs ; chaque appareil et chaque bâtiment en consomme.

Chaque appareil a trois modes. Le Chasseur vole par-dessus les reliefs, il est rapide et fragile. Le Strider glisse au sol. Le Titan marche, il est lent, son armure est doublée et ses dégâts augmentent de 60 %. Changer de mode prend une seconde et demie, pendant laquelle l'appareil ne tire pas.

La Nuée pond dans ses nids. Elle envoie une vague sur la Citadelle toutes les 90 secondes environ, puis de plus en plus souvent. Le Nid-mère lance aussi des Dévoreurs : chacun va se poser sur un gisement libre et y fait pousser un nid. Tant qu'une Spire est debout, le Nid-mère ne reçoit que 20 % des dégâts.

| Geste | Effet |
|---|---|
| Clic gauche, ou cadre à la souris | Sélectionner |
| Double clic sur un appareil | Sélectionner tous ceux du même type à l'écran |
| Clic droit | Déplacer, ou attaquer la cible visée |
| C, X, T | Passer en Chasseur, Strider, Titan |
| A puis clic | Avancer en attaquant |
| S, H | Arrêter, tenir la position |
| B puis clic | Tirer le canon principal de la Citadelle dans cette direction |
| Maj + chiffre, puis chiffre | Former un groupe, le rappeler |
| Flèches, bords de l'écran, minicarte, bouton du milieu | Déplacer la vue |
| Molette | Zoom |
| Espace | Revenir à la Citadelle |
| P, + et -, M | Pause, vitesse du jeu, son |

## Ce que contient ce premier lot

Une mission complète sur une carte de 96 × 96 cases. Quatre appareils (Faucon, Rapière, Bastion, Spectre) dans leurs trois modes. Six bâtiments : réacteur, foreuse, hangar, tourelle, atelier, radar. La Nuée a des Frelons, des Bourdons, des Dévoreurs, des nids, des Spires et le Nid-mère.

Quatre appareils de soutien ont déjà leur modèle 3D dans `public/assets/` (Forge, Vigie, Égide, Marteau) mais ne sont pas encore dans le jeu.

Le jeu se joue à la souris et au clavier. Il n'y a pas de commandes tactiles, pas de brouillard de guerre, pas de sauvegarde, pas de multijoueur.

## Organisation du code

`public/js/sim.js` contient toute la règle du jeu. La simulation avance par pas fixes de 50 ms, elle est déterministe et ne dépend pas de l'affichage : elle tourne aussi sous Node. `data.js` regroupe tout ce qui se règle (coûts, points de vie, armes, rythme de la Nuée, taille des modèles). `map.js` fabrique la carte et cherche les chemins. `render.js` affiche, `input.js` lit la souris et le clavier, `hud.js` dessine l'interface, `audio.js` synthétise les sons. `bot.js` est un joueur automatique qui ne joue que par les mêmes ordres qu'un joueur.

## Tests

```bash
npm test
```

Cinq tests sous Node : la carte est praticable au sol, deux parties identiques donnent le même état, les ordres de base fonctionnent, la Citadelle tombe si le joueur ne fait rien, le joueur automatique gagne.

```bash
npm run test:navigateur
```

Ce test ouvre le jeu dans Chromium sans écran (il faut Playwright), refait les gestes d'un joueur avec de vrais clics et de vraies touches, puis laisse le joueur automatique finir la partie. Il échoue à la première erreur dans la console. Les captures vont dans `test/captures/`.

`node test/diag.mjs 7 2400` imprime le journal d'une partie du joueur automatique, toutes les 30 secondes de jeu.

L'équilibrage a été réglé sur ces parties automatiques : le joueur automatique gagne en 9 minutes environ, et sans rien faire la Citadelle tombe vers 15 minutes. Personne n'a encore joué une partie à la main.

## Modèles 3D

Les douze modèles d'appareils, le Frelon, le Bourdon, le Dévoreur, la Citadelle et l'astéroïde viennent de TRIWING. Neuf d'entre eux (les trois modes du Faucon, les Chasseurs de la Rapière et du Bastion, le Frelon, le Bourdon, le Dévoreur, la Citadelle) sont les versions haute définition du 29 novembre 2026. Les quinze autres modèles ont été générés avec Higgsfield pour ce jeu. Les identifiants de tous les jobs sont dans `Higgsfield/jobs.md`.

Les maillages bruts font 20 000 à 113 000 triangles. `tools/alleger.mjs` les ramène à quelques milliers et recalcule leur texture :

```bash
npm install
```

```bash
pip install numpy scipy trimesh pyfqmr xatlas pillow
```

```bash
node tools/alleger.mjs brut.glb public/assets/nom.glb 6000 1024
```
