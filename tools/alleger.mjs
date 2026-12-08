// Allege un GLB Higgsfield pour le jeu : peu de triangles, une seule texture de couleur recalculee.
// Usage : node tools/alleger.mjs <entree.glb> <sortie.glb> <triangles> <taille_texture>
// Enchaine trois etapes : prepare.mjs (aplatit), rebake.py (simplifie, redeplie, recalcule la texture), finalise.mjs (WebP, quantification).
// Dependances : npm install (gltf-transform, sharp) et pip install numpy scipy trimesh pyfqmr xatlas pillow.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const [src, dst, tris = '6000', tex = '1024'] = process.argv.slice(2);
if (!src || !dst) { console.error('Usage : node tools/alleger.mjs <entree.glb> <sortie.glb> <triangles> <taille_texture>'); process.exit(1); }
const tmp = mkdtempSync(join(tmpdir(), 'alleger-')), a = join(tmp, 'a.glb'), b = join(tmp, 'b.glb');
const lancer = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
lancer('node', [join(ici, 'prepare.mjs'), resolve(src), a]);
lancer('python3', [join(ici, 'rebake.py'), a, b, tris, tex]);
lancer('node', [join(ici, 'finalise.mjs'), b, resolve(dst)]);
