// Etape 3 de l'allegement : texture en WebP, attributs quantifies.
// Usage : node tools/finalise.mjs <entree.glb> <sortie.glb> [taille_texture]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, textureCompress, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';

const [src, dst, sizeArg] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const opts = { encoder: sharp, targetFormat: 'webp', quality: 86 };
if (sizeArg) opts.resize = [+sizeArg, +sizeArg];
await doc.transform(prune(), dedup(), textureCompress(opts),
  quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12 }));
await io.write(dst, doc);
