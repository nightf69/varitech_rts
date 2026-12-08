// Etape 1 de l'allegement : aplatit le GLB en un seul maillage non quantifie, avec une texture de couleur en PNG.
// Usage : node tools/prepare.mjs <entree.glb> <sortie.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress, flatten, join, dequantize, unpartition } from '@gltf-transform/functions';
import sharp from 'sharp';

const [src, dst] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
for (const mat of doc.getRoot().listMaterials()) {
  // La carte emissive (les lueurs de la Nuee) est ajoutee a la couleur : le jeu n'affiche qu'une texture par modele.
  const base = mat.getBaseColorTexture(), lueur = mat.getEmissiveTexture();
  if (base && lueur) {
    const [w, h] = base.getSize();
    const calque = await sharp(lueur.getImage()).resize(w, h).removeAlpha().png().toBuffer();
    base.setImage(await sharp(base.getImage()).composite([{ input: calque, blend: 'add' }]).png().toBuffer()).setMimeType('image/png');
  }
  mat.setMetallicRoughnessTexture(null); mat.setOcclusionTexture(null); mat.setNormalTexture(null); mat.setEmissiveTexture(null);
}
await doc.transform(dequantize(), flatten(), join(), prune(), textureCompress({ encoder: sharp, targetFormat: 'png' }), unpartition());
for (const ext of doc.getRoot().listExtensionsUsed()) ext.dispose();
await io.write(dst, doc);
