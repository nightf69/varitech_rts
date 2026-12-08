# Jobs Higgsfield de Tête de pont (7 décembre 2026)

Recette : image de référence (GPT Image 2.6, 1:1, objet seul sur fond gris clair, vue trois quarts),
puis `image_to_3d` (Meshy) avec `should_texture: true`. Devis : 0,75 crédit l'image, 30 crédits le modèle.

Total d'après ces devis : 17 images (12,75 crédits) et 15 modèles (450 crédits), soit 462,75 crédits.

| n° | Objet | Fichier (`public/assets/`) | Image de référence | Modèle 3D |
|---|---|---|---|---|
| 01 | Réacteur | `reacteur.glb` | `765da017-6ec3-481d-a3d5-ec2862aa7295` | `528a1ad8-ae9b-411b-ae09-06e9aaf3ad59` |
| 02 | Foreuse | `foreuse.glb` | `67076c1f-f87f-44ba-99a4-bdc19f90276e` | `7e084b67-7a3c-4cbe-920a-79ada938e188` |
| 03 | Hangar | `hangar.glb` | `5a4dfecb-aaa6-4fa3-9096-ba6c9c94de40` | `93c2159d-38c6-4a35-b882-ca6e68780506` |
| 04 | Atelier | `atelier.glb` | `a13d06a5-a167-4b85-94a9-2293b39845a6` | `43d5029c-acb8-48f5-9e68-db519b015fdd` |
| 05 | Tourelle | `tourelle.glb` | `53e29761-4d04-4fc0-b628-943da0a78f24` | `38704917-f02f-4917-b652-655380ed6e32` |
| 06 | Radar | `radar.glb` | `d56f97df-d0e1-484b-8f63-76ef9632c28e` | `a798c011-3d84-4cd3-b03b-d020745743d6` |
| 07 | Nid | `nid.glb` | `22ec9df6-498b-4420-ba88-9be69cf56754` | `9ccaa2a3-7f7f-4e1d-838a-769b2e649885` |
| 08 | Nid-mère | `nid_mere.glb` | `fe75e64f-db97-4390-9a24-fa0a2a64b170` | `0ca93241-0984-463d-8380-1f2fa7d461b8` |
| 09 | Spire | `spire.glb` | `cd2d44ad-c20d-4eb6-a3e0-7b2c8a853ffd` | `83a1999c-92d9-4e52-9e5c-dc28184d207f` |
| 10 | TW-8 Forge | `forge.glb` | `7d8a77a5-dbab-4e28-b0bc-3e3a5ee26e59` | `a8b4b184-3174-456d-8b5d-b141d6cff458` |
| 11 | TW-5 Vigie | `vigie.glb` | `a3fe4af3-ff2e-48be-b03e-c4ef8fc51f8a` | `bece71de-a0fa-40c9-983a-c85e9bf2e3fa` |
| 12 | TW-3 Égide | `egide.glb` | `a48b9e29-ec11-4af2-b9c2-794786d6a2f4` (2e version, tête à visière) | `d6134670-9072-4377-acd5-46c7c3e0154c` |
| 13 | TW-12 Marteau | `marteau.glb` | `1375f387-6546-45bf-9454-ff034278c91c` (2e version, tête à lentille) | `bd4f9fa4-587e-43fe-9f56-889a6c08ac25` |
| 14 | Gisement | `gisement.glb` | `a27b5c5f-b315-4cc9-8eb2-e71aa32dc4bf` | `9e8458a9-b6af-4a2e-a282-f305f6f2cdcb` |
| 15 | Monolithe | `monolithe.glb` | `b297692b-7304-42c5-b5d1-477f1756f383` | `50f7b68b-49d2-4f3b-b20a-eff334eee272` |

Premières versions écartées des robots 12 et 13 (tête trop proche d'un mecha existant) :
`08a4970d-4bb8-40d6-b563-f7667e8abdca`, `c55dc9bf-a696-4d40-bc3a-859498492ab5`.

Les fichiers de `public/assets/` sont les versions allégées par `tools/alleger.mjs` (2 000 à 10 000 triangles, texture de 512 ou 1 024 px).
Les maillages bruts (30 000 triangles, 5 à 7 Mo chacun) restent téléchargeables depuis Higgsfield avec les identifiants ci-dessus.
