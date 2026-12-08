// Fabrique dist/ : la variante du jeu a publier la ou les fichiers .glb ne sont pas servis (artifact claude.ai).
// Chaque modele devient un glTF en .json (geometrie incluse en base64) et sa texture un .webp a cote.
// Usage : node tools/artifact.mjs
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELES } from '../public/js/data.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..'), pub = join(racine, 'public'), dist = join(racine, 'dist');
if (existsSync(dist)) rmSync(dist, { recursive: true });
cpSync(pub, dist, { recursive: true, filter: (src) => !src.endsWith('.glb') });
mkdirSync(join(dist, 'assets'), { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let total = 0;
for (const cle of Object.keys(MODELES)) {
  const doc = await io.read(join(pub, 'assets', `${cle}.glb`));
  const { json, resources } = await io.writeJSON(doc, { basename: cle });
  for (const b of json.buffers || []) {
    const data = resources[b.uri];
    b.uri = `data:application/octet-stream;base64,${Buffer.from(data).toString('base64')}`;
  }
  (json.images || []).forEach((im, i) => {
    const nom = `${cle}${i ? `_${i}` : ''}.webp`;
    writeFileSync(join(dist, 'assets', nom), resources[im.uri]); total += resources[im.uri].length;
    im.uri = nom;
  });
  const txt = JSON.stringify(json);
  writeFileSync(join(dist, 'assets', `${cle}.json`), txt); total += txt.length;
}
const data = join(dist, 'js', 'data.js');
writeFileSync(data, readFileSync(data, 'utf8').replace("FORMAT_MODELES = 'glb'", "FORMAT_MODELES = 'json'"));
console.log(`dist/ : ${Object.keys(MODELES).length} modèles, ${(total / 1e6).toFixed(1)} Mo`);
