"""Etape 2 de l'allegement : simplifie la geometrie, redeplie les UV et recalcule la texture.

Les maillages Higgsfield ont un depliage UV tres morcele : simplifier en gardant leurs UV etale la texture.
Ici on oublie les UV d'origine. On simplifie la forme seule, on deplie le maillage simplifie (xatlas),
puis chaque texel du nouvel atlas prend la couleur du point le plus proche sur le modele d'origine.

Usage : python3 tools/rebake.py <entree.glb> <sortie.glb> <triangles> <taille_texture>
Dependances : numpy, scipy, trimesh, pyfqmr, xatlas, pillow.
"""
import sys
import numpy as np
import trimesh
import pyfqmr
import xatlas
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage

src, dst, target, size = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
m = trimesh.load(src, force='mesh', process=False)
V, F = np.asarray(m.vertices, dtype=np.float64), np.asarray(m.faces)
uv = np.asarray(m.visual.uv, dtype=np.float64)
tex = np.asarray(m.visual.material.baseColorTexture.convert('RGB'), dtype=np.float32)
TH, TW = tex.shape[:2]
diag = float(np.linalg.norm(V.max(0) - V.min(0)))

# 1. Nuage de points colores pris sur la surface d'origine.
rng = np.random.default_rng(1)
tri = V[F]
area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
N = 1_600_000
fid = rng.choice(len(F), size=N, p=area / area.sum())
r1, r2 = np.sqrt(rng.random(N)), rng.random(N)
bary = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], axis=1)
pts = (tri[fid] * bary[:, :, None]).sum(1)
suv = (uv[F[fid]] * bary[:, :, None]).sum(1)
suv -= np.floor(suv)
px = np.clip((suv[:, 0] * TW).astype(int), 0, TW - 1)
py = np.clip(((1 - suv[:, 1]) * TH).astype(int), 0, TH - 1)
cols = tex[py, px]
fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20
NW = 0.02 * diag  # poids de la normale : evite de prendre la couleur de l'autre face d'une aile mince
tree = cKDTree(np.hstack([pts, fn[fid] * NW]))

# 2. Simplification de la forme seule (sommets soudes par position).
key = np.round(V / (diag * 1e-5)).astype(np.int64)
_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
Vw, Fw = V[first], inv.reshape(-1)[F]
Fw = Fw[(Fw[:, 0] != Fw[:, 1]) & (Fw[:, 1] != Fw[:, 2]) & (Fw[:, 0] != Fw[:, 2])]
if len(Fw) > target:
    s = pyfqmr.Simplify()
    s.setMesh(Vw, Fw)
    s.simplify_mesh(target_count=target, aggressiveness=6, preserve_border=True, verbose=False)
    v2, f2, _ = s.getMesh()
else:
    v2, f2 = Vw, Fw
v2, f2 = np.asarray(v2, dtype=np.float32), np.asarray(f2, dtype=np.uint32)

# 3. Nouveau depliage.
atlas = xatlas.Atlas()
atlas.add_mesh(v2, f2)
po = xatlas.PackOptions()
po.resolution = size
po.padding = 3
po.bilinear = True
atlas.generate(pack_options=po)
vmap, idx, uvs = atlas[0]
P = v2[vmap].astype(np.float64)

# 4. Rasterisation des triangles dans l'atlas : position et normale 3D de chaque texel.
S = size
pos_img = np.zeros((S, S, 3))
nrm_img = np.zeros((S, S, 3))
mask = np.zeros((S, S), dtype=bool)
tuv = uvs[idx] * [S, S]
tuv[:, :, 1] = S - tuv[:, :, 1]
tp = P[idx]
tn = np.cross(tp[:, 1] - tp[:, 0], tp[:, 2] - tp[:, 0])
tn /= np.linalg.norm(tn, axis=1, keepdims=True) + 1e-20
for t in range(len(idx)):
    a, b, c = tuv[t]
    x0, x1 = int(max(0, np.floor(min(a[0], b[0], c[0]) - 1))), int(min(S - 1, np.ceil(max(a[0], b[0], c[0]) + 1)))
    y0, y1 = int(max(0, np.floor(min(a[1], b[1], c[1]) - 1))), int(min(S - 1, np.ceil(max(a[1], b[1], c[1]) + 1)))
    if x1 < x0 or y1 < y0:
        continue
    gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
    d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if abs(d) < 1e-12:
        continue
    w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / d
    w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / d
    w2 = 1 - w0 - w1
    e = 0.6 / max(1.0, np.sqrt(abs(d)))  # marge d'environ un demi-texel autour du triangle
    inside = (w0 >= -e) & (w1 >= -e) & (w2 >= -e)
    if not inside.any():
        continue
    w = np.stack([w0, w1, w2], axis=-1)
    w = np.clip(w, 0, 1)
    w /= w.sum(-1, keepdims=True)
    p3 = w @ tp[t]
    sub = (slice(y0, y1 + 1), slice(x0, x1 + 1))
    strict = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
    write = inside & (strict | ~mask[sub])
    pos_img[sub][write] = p3[write]
    nrm_img[sub][write] = tn[t]
    mask[sub] |= inside

# 5. Couleur : moyenne des 2 points d'origine les plus proches.
q = np.hstack([pos_img[mask], nrm_img[mask] * NW])
_, nn = tree.query(q, k=2, workers=-1)
out = np.zeros((S, S, 3), dtype=np.float32)
out[mask] = cols[nn].mean(1)
# Les texels vides prennent la couleur du texel rempli le plus proche (pas de lisere noir aux coutures).
_, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
out = out[iy, ix]
img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGB')

# 6. Normales lissees sur la forme soudee, puis export.
smooth = trimesh.Trimesh(v2, f2, process=False).vertex_normals[vmap]
mat = trimesh.visual.material.PBRMaterial(baseColorTexture=img, metallicFactor=0.1, roughnessFactor=0.8)
res = trimesh.Trimesh(P, idx, vertex_normals=smooth, process=False,
                      visual=trimesh.visual.TextureVisuals(uv=uvs, material=mat))
res.export(dst)
print(f"{src.split('/')[-1]} : {len(F)} -> {len(idx)} triangles, atlas {S} px, {int(mask.mean() * 100)} % rempli")
