// Affichage 3D. Lit la simulation, ne la modifie jamais.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CELL, GRID, TAILLE, TICK, MODELES, UNITS, BATS, NUEE, ECO, FORMAT_MODELES } from './data.js';

const N = GRID;
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecart = (a, b) => { const d = b - a; return Math.atan2(Math.sin(d), Math.cos(d)); };
const hasard = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

const COULEUR_TIR = {
  laser: [0.45, 0.8, 1.0, 0.16, 2.2], rail: [0.85, 0.6, 1.0, 0.2, 5], missile: [1.0, 0.55, 0.15, 0.4, 1.6],
  acide: [0.55, 1.0, 0.15, 0.22, 1.6], torpille: [1.0, 0.75, 0.1, 0.55, 2.0],
};

export class Rendu {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x04050a);
    this.cam = new THREE.PerspectiveCamera(36, 1, 2, 5000);
    this.vue = { x: TAILLE * 0.18, z: TAILLE * 0.8, d: 130, angle: 1.0 };   // angle : inclinaison de la camera, en radians
    const soleil = new THREE.DirectionalLight(0xfff1dc, 2.7); soleil.position.set(-0.55, 1, 0.4); this.scene.add(soleil);
    this.scene.add(new THREE.HemisphereLight(0xaab9ff, 0x5a5262, 1.25));
    this.inst = {}; this.base = {};
    this.effets = []; this.pings = [];
    this.m = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.v2 = new THREE.Vector3();
    this.euler = new THREE.Euler(0, 0, 0, 'YXZ'); this.ech = new THREE.Vector3(); this.coul = new THREE.Color();
    this.rayon = new THREE.Raycaster(); this.plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.temps = 0;
    this.taille();
  }

  taille() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h;
  }

  // ---------- chargement des modeles ----------
  async charger(progres) {
    const loader = new GLTFLoader(), cles = Object.keys(MODELES); let fait = 0;
    await Promise.all(cles.map(async (cle) => {
      const d = MODELES[cle];
      try {
        const g = await this.lireModele(loader, cle);
        let mesh = null; g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
        const geo = mesh.geometry, mat = mesh.material;
        mat.metalness = 0.1; mat.roughness = 0.82;
        if (mat.map) { mat.emissiveMap = mat.map; mat.emissive = new THREE.Color(0x30303a); }   // un peu de lumiere propre : les faces a l'ombre restent lisibles
        geo.computeBoundingBox();
        const box = geo.boundingBox.clone().applyMatrix4(mesh.matrixWorld), s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
        const k = d.dim / (d.plat ? Math.max(s.x, s.z) : Math.max(s.x, s.y, s.z));
        const base = new THREE.Matrix4().makeRotationY(d.ry)
          .multiply(new THREE.Matrix4().makeScale(k, k, k))
          .multiply(new THREE.Matrix4().makeTranslation(-c.x, d.ancre === 'sol' ? -box.min.y + (d.leve || 0) / k : -c.y, -c.z))
          .multiply(mesh.matrixWorld);
        const im = new THREE.InstancedMesh(geo, mat, d.n);
        im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        im.setColorAt(0, new THREE.Color(1, 1, 1));
        this.scene.add(im); this.inst[cle] = im; this.base[cle] = base;
      } catch (err) {
        if (!d.option) throw new Error(`Modèle manquant : ${cle} (${err.message})`);
      }
      if (progres) progres(++fait / cles.length);
    }));
  }

  // En .glb, lecture directe. En .json (variante artifact), la geometrie est en base64 dans le fichier :
  // on la decode ici et on la passe au chargeur par le cache de Three.js, sans requete vers une adresse data:.
  async lireModele(loader, cle) {
    if (FORMAT_MODELES === 'glb') return loader.loadAsync(`assets/${cle}.glb`);
    const rep = await fetch(`assets/${cle}.json`);
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    const json = await rep.json(), cles = [];
    THREE.Cache.enabled = true;
    (json.buffers || []).forEach((b, i) => {
      const txt = atob(b.uri.slice(b.uri.indexOf(',') + 1)), octets = new Uint8Array(txt.length);
      for (let k = 0; k < txt.length; k++) octets[k] = txt.charCodeAt(k);
      b.uri = `${cle}-${i}.bin`; cles.push(`assets/${b.uri}`); THREE.Cache.add(`assets/${b.uri}`, octets.buffer);
    });
    const g = await new Promise((ok, ko) => loader.parse(JSON.stringify(json), 'assets/', ok, ko));
    for (const k of cles) THREE.Cache.remove(k);
    return g;
  }

  // ---------- monde ----------
  construireMonde(sim) {
    const carte = sim.carte, R = 2, M = N * R + 1;
    const pos = new Float32Array(M * M * 3), col = new Float32Array(M * M * 3), uv = new Float32Array(M * M * 2);
    const bloque = (x, z) => (x < 0 || z < 0 || x >= N || z >= N) ? true : carte.hauteur[z * N + x] > 0;
    const sommet = (x, z) => 3.2 + borne((carte.relief[borne(z, 0, N - 1) * N + borne(x, 0, N - 1)] - 0.585) * 75, 0, 10);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const gx = i / R, gz = j / R, k = j * M + i;
      const xs = Number.isInteger(gx) ? [gx - 1, gx] : [Math.floor(gx)], zs = Number.isInteger(gz) ? [gz - 1, gz] : [Math.floor(gz)];
      let h = 1e9;
      for (const z of zs) for (const x of xs) h = Math.min(h, bloque(x, z) ? sommet(x, z) : 0);
      const bruit = hasard(i, j);
      if (h > 0) h += (bruit - 0.5) * 1.6; else h = (bruit - 0.5) * 0.12;
      pos[k * 3] = gx * CELL; pos[k * 3 + 1] = h; pos[k * 3 + 2] = gz * CELL;
      uv[k * 2] = gx / N * 14; uv[k * 2 + 1] = gz / N * 14;
      const rel = carte.relief[borne(Math.floor(gz), 0, N - 1) * N + borne(Math.floor(gx), 0, N - 1)];
      let cr, cg, cb;
      if (h > 0.6) { const t = borne(h / 13, 0, 1); cr = 0.36 + t * 0.3; cg = 0.34 + t * 0.27; cb = 0.36 + t * 0.26; }
      else { const t = rel * 0.5 + bruit * 0.18; cr = 0.26 + t * 0.2; cg = 0.27 + t * 0.2; cb = 0.33 + t * 0.22; }
      col[k * 3] = cr; col[k * 3 + 1] = cg; col[k * 3 + 2] = cb;
    }
    const ind = new Uint32Array((M - 1) * (M - 1) * 6); let p = 0;
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
      const a = j * M + i, b = a + 1, c = a + M, d = c + 1;
      if ((i + j) & 1) { ind[p++] = a; ind[p++] = c; ind[p++] = b; ind[p++] = b; ind[p++] = c; ind[p++] = d; }
      else { ind[p++] = a; ind[p++] = c; ind[p++] = d; ind[p++] = a; ind[p++] = d; ind[p++] = b; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(ind, 1));
    geo.computeVertexNormals();
    const sol = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: this.textureSol(), roughness: 0.96, metalness: 0.02, flatShading: true }));
    this.scene.add(sol); this.sol = sol;
    // Le socle : l'asteroide sous le plateau.
    const socle = new THREE.Mesh(new THREE.BoxGeometry(TAILLE, 90, TAILLE), new THREE.MeshStandardMaterial({ color: 0x24222a, roughness: 1 }));
    socle.position.set(TAILLE / 2, -45.3, TAILLE / 2); this.scene.add(socle);
    // Etoiles.
    const ne = 1800, pe = new Float32Array(ne * 3), ce = new Float32Array(ne * 3);
    for (let i = 0; i < ne; i++) {
      const u = hasard(i, 1) * 2 - 1, a = hasard(i, 2) * 6.283, r = Math.sqrt(1 - u * u), l = 0.35 + hasard(i, 3) * 0.65, t = hasard(i, 4);
      pe[i * 3] = TAILLE / 2 + 2200 * r * Math.cos(a); pe[i * 3 + 1] = 2200 * u; pe[i * 3 + 2] = TAILLE / 2 + 2200 * r * Math.sin(a);
      ce[i * 3] = l * (0.8 + 0.2 * t); ce[i * 3 + 1] = l * 0.88; ce[i * 3 + 2] = l * (1 - 0.2 * t);
    }
    const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(pe, 3)); ge.setAttribute('color', new THREE.BufferAttribute(ce, 3));
    this.scene.add(new THREE.Points(ge, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, toneMapped: false })));
    // Rochers a la derive autour du plateau.
    const ast = this.inst.asteroid;
    if (ast) {
      for (let i = 0; i < 60; i++) {
        const a = hasard(i, 9) * 6.283, d = TAILLE * 0.75 + hasard(i, 10) * 420, e = 6 + hasard(i, 11) ** 2 * 60;
        this.euler.set(hasard(i, 12) * 6, hasard(i, 13) * 6, hasard(i, 14) * 6); this.q.setFromEuler(this.euler);
        this.m.compose(this.v.set(TAILLE / 2 + Math.cos(a) * d, -70 + hasard(i, 15) * 110, TAILLE / 2 + Math.sin(a) * d), this.q, this.ech.set(e, e * 0.8, e)).multiply(this.base.asteroid);
        ast.setMatrixAt(i, this.m);
      }
      ast.count = 60; ast.instanceMatrix.needsUpdate = true;
    }
    const mono = this.inst.monolithe;
    carte.monolithes.forEach((mo, i) => {
      if (!mono || i >= MODELES.monolithe.n) return;
      this.q.setFromAxisAngle(this.v.set(0, 1, 0), mo.cap);
      this.m.compose(this.v2.set(mo.x, 0, mo.z), this.q, this.ech.set(mo.ech, mo.ech * 1.2, mo.ech)).multiply(this.base.monolithe);
      mono.setMatrixAt(i, this.m);
    });
    if (mono) { mono.count = Math.min(carte.monolithes.length, MODELES.monolithe.n); mono.instanceMatrix.needsUpdate = true; }

    // Objets partages : anneaux de selection, ombres, projectiles, eclats, fantome de construction, rayon du canon.
    const anneau = new THREE.RingGeometry(0.86, 1, 40); anneau.rotateX(-Math.PI / 2);
    this.anneaux = new THREE.InstancedMesh(anneau, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), 220);
    const disque = new THREE.CircleGeometry(1, 20); disque.rotateX(-Math.PI / 2);
    this.ombres = new THREE.InstancedMesh(disque, new THREE.MeshBasicMaterial({ map: this.textureOmbre(), transparent: true, opacity: 0.7, depthWrite: false, color: 0x000000 }), 520);
    this.tirs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), 700);
    this.eclats = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: this.textureLueur(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), 160);
    for (const im of [this.anneaux, this.ombres, this.tirs, this.eclats]) {
      im.frustumCulled = false; im.count = 0; im.setColorAt(0, new THREE.Color(1, 1, 1)); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(im);
    }
    this.anneaux.renderOrder = 2; this.ombres.renderOrder = 1;
    this.fantome = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.35, depthWrite: false }));
    this.fantome.visible = false; this.scene.add(this.fantome);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); cyl.rotateX(Math.PI / 2);
    this.faisceau = new THREE.Mesh(cyl, new THREE.MeshBasicMaterial({ color: 0x9fdcff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.faisceau.visible = false; this.scene.add(this.faisceau); this.faisceauAge = 9;
  }

  textureSol() {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#b4b4b4'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const v = 120 + Math.floor(hasard(i, 21) * 120), r = 0.6 + hasard(i, 22) * 2.4;
      g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.beginPath(); g.arc(hasard(i, 23) * 512, hasard(i, 24) * 512, r, 0, 6.3); g.fill();
    }
    for (let i = 0; i < 26; i++) {   // petits crateres
      const x = hasard(i, 31) * 512, y = hasard(i, 32) * 512, r = 6 + hasard(i, 33) * 20;
      const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      gr.addColorStop(0, 'rgba(70,70,70,0.55)'); gr.addColorStop(0.75, 'rgba(110,110,110,0.25)'); gr.addColorStop(0.9, 'rgba(235,235,235,0.5)'); gr.addColorStop(1, 'rgba(180,180,180,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  textureLueur() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  textureOmbre() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  // ---------- camera et conversions ----------
  placerCamera() {
    const v = this.vue;
    v.x = borne(v.x, 0, TAILLE); v.z = borne(v.z, 0, TAILLE); v.d = borne(v.d, 40, 270);
    this.cam.position.set(v.x, v.d * Math.sin(v.angle), v.z + v.d * Math.cos(v.angle));
    this.cam.lookAt(v.x, 0, v.z); this.cam.updateMatrixWorld();
  }
  pointSol(px, py) {
    this.rayon.setFromCamera(new THREE.Vector2(px / this.w * 2 - 1, -(py / this.h) * 2 + 1), this.cam);
    const p = this.rayon.ray.intersectPlane(this.plan, new THREE.Vector3());
    return p ? { x: p.x, z: p.z } : null;
  }
  ecran(x, y, z) {
    this.v.set(x, y, z).project(this.cam);
    return { x: (this.v.x + 1) / 2 * this.w, y: (1 - this.v.y) / 2 * this.h, devant: this.v.z < 1 };
  }
  // Taille a l'ecran, en pixels, d'une longueur du monde placee en (x, y, z).
  pixels(x, y, z, longueur) {
    const d = this.cam.position.distanceTo(this.v.set(x, y, z));
    return longueur * this.h / (2 * Math.tan(this.cam.fov * Math.PI / 360) * d);
  }

  // ---------- effets ----------
  evenement(ev) {
    if (ev.t === 'explosion') {
      const c = ev.camp === 1 ? [0.7, 1, 0.25] : [1, 0.7, 0.3];
      this.effets.push({ x: ev.x, y: ev.y, z: ev.z, age: 0, vie: 0.55 + ev.taille * 0.03, taille: ev.taille, c });
      this.effets.push({ x: ev.x, y: ev.y, z: ev.z, age: 0, vie: 0.25, taille: ev.taille * 1.6, c: [1, 1, 0.9] });
    } else if (ev.t === 'impact') {
      if (this.effets.length > 140) return;
      const k = COULEUR_TIR[ev.tir] || COULEUR_TIR.laser;
      this.effets.push({ x: ev.x, y: ev.y, z: ev.z, age: 0, vie: ev.zone ? 0.4 : 0.14, taille: ev.zone ? ev.zone * 0.9 : 0.7, c: k });
    } else if (ev.t === 'rayon') {
      const dx = ev.x1 - ev.x0, dz = ev.z1 - ev.z0, L = Math.hypot(dx, dz), f = this.faisceau;
      f.position.set((ev.x0 + ev.x1) / 2, 7, (ev.z0 + ev.z1) / 2); f.rotation.set(0, Math.atan2(dx, dz), 0); f.userData.L = L; f.visible = true; this.faisceauAge = 0;
    }
  }
  ping(x, z, couleur) { this.pings.push({ x, z, age: 0, couleur }); }

  // ---------- une image ----------
  image(sim, alpha, dt, etat) {
    this.temps += dt;
    this.placerCamera();
    const compte = {}; for (const k in this.inst) if (k !== 'asteroid' && k !== 'monolithe') compte[k] = 0;
    const m = this.m, q = this.q, eu = this.euler, T = this.temps;
    let nOmbre = 0, nAnneau = 0;
    const sel = etat.selection;

    const poser = (cle, x, y, z, cap, roulis, sx, sy, teinte) => {
      const im = this.inst[cle]; if (!im) return;
      const i = compte[cle]; if (i >= MODELES[cle].n) return;
      eu.set(0, cap, roulis); q.setFromEuler(eu);
      m.compose(this.v.set(x, y, z), q, this.ech.set(sx, sy, sx)).multiply(this.base[cle]);
      im.setMatrixAt(i, m); im.setColorAt(i, teinte); compte[cle] = i + 1;
    };
    const ombre = (x, z, r, force) => {
      if (nOmbre >= 520) return;
      m.makeScale(r, 1, r).setPosition(x, 0.14, z); this.ombres.setMatrixAt(nOmbre, m); this.ombres.setColorAt(nOmbre, this.coul.setScalar(force)); nOmbre++;
    };
    const anneau = (x, z, r, c) => {
      if (nAnneau >= 220) return;
      m.makeScale(r, 1, r).setPosition(x, 0.2, z); this.anneaux.setMatrixAt(nAnneau, m); this.anneaux.setColorAt(nAnneau, c); nAnneau++;
    };
    const blanc = new THREE.Color(1, 1, 1), chantierJ = new THREE.Color(0.45, 0.62, 1.0), chantierN = new THREE.Color(0.5, 0.35, 0.5);
    const vert = new THREE.Color(0.3, 1, 0.45), rouge = new THREE.Color(1, 0.25, 0.2), bleu = new THREE.Color(0.4, 0.75, 1);

    for (const g of sim.carte.gisements) {
      if (!g.occupant) poser('gisement', g.x, 0, g.z, g.id * 1.7, 0, 1, g.reste > 0 ? 1 : 0.35, g.reste > 0 ? blanc : chantierN);
    }
    for (const e of sim.ents) {
      const x = e.px + (e.x - e.px) * alpha, z = e.pz + (e.z - e.pz) * alpha, y = e.palt + (e.alt - e.palt) * alpha;
      const cap = e.pcap + ecart(e.pcap, e.cap) * alpha;
      if (e.cat === 'bat') {
        const d = BATS[e.type], ch = e.chantier;
        poser(d.modele, x, 0, z, d.tourne ? cap : 0, 0, 1, 0.2 + 0.8 * ch, ch < 1 ? (e.camp ? chantierN : chantierJ) : blanc);
        ombre(x, z, e.rayon * 1.25, 0.5);
        if (sel.has(e.id)) anneau(x, z, e.rayon * 1.05, e.camp ? rouge : vert);
      } else {
        let cle, s = 1;
        if (e.cat === 'unite') {
          cle = UNITS[e.type].modeles[e.mode];
          if (e.transfo > 0) s = 1 - 0.5 * Math.sin(Math.PI * (1 - e.transfo / ECO.dureeTransfo));
        } else cle = NUEE[e.type].modele;
        // roulis dans les virages, lisse d'une image a l'autre
        const vise = e.air ? borne(-ecart(e.pcap, e.cap) / TICK * 0.35, -0.8, 0.8) : 0;
        e.vr = (e.vr || 0) + (vise - (e.vr || 0)) * Math.min(1, dt * 6);
        const flotte = e.cat === 'unite' && e.mode === 1 ? Math.sin(T * 2.2 + e.id) * 0.18 : 0;
        poser(cle, x, y + flotte, z, cap, e.vr, s, s, blanc);
        ombre(x, z, e.rayon * (e.air ? 1.0 : 1.35), e.air ? 0.28 : 0.6);
        if (sel.has(e.id)) anneau(x, z, e.rayon * 1.25, e.camp ? rouge : vert);
      }
    }
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i]; p.age += dt;
      if (p.age > 0.5) { this.pings.splice(i, 1); continue; }
      anneau(p.x, p.z, 1 + (1 - p.age / 0.5) * 3.5, p.couleur === 'rouge' ? rouge : p.couleur === 'bleu' ? bleu : vert);
    }
    for (const k in compte) { const im = this.inst[k]; im.count = compte[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    this.ombres.count = nOmbre; this.ombres.instanceMatrix.needsUpdate = true; this.ombres.instanceColor.needsUpdate = true;
    this.anneaux.count = nAnneau; this.anneaux.instanceMatrix.needsUpdate = true; this.anneaux.instanceColor.needsUpdate = true;

    // projectiles
    let nt = 0; const obj = this.obj || (this.obj = new THREE.Object3D());
    for (const p of sim.projs) {
      if (nt >= 700) break;
      const k = COULEUR_TIR[p.tir] || COULEUR_TIR.laser;
      const x = p.px + (p.x - p.px) * alpha, y = p.py + (p.y - p.py) * alpha, z = p.pz + (p.z - p.pz) * alpha;
      obj.position.set(x, y, z); obj.lookAt(p.tx, p.ty, p.tz); obj.scale.set(k[3], k[3], k[4]); obj.updateMatrix();
      this.tirs.setMatrixAt(nt, obj.matrix); this.tirs.setColorAt(nt, this.coul.setRGB(k[0], k[1], k[2])); nt++;
    }
    this.tirs.count = nt; this.tirs.instanceMatrix.needsUpdate = true; this.tirs.instanceColor.needsUpdate = true;

    // eclats
    let ne = 0;
    for (let i = this.effets.length - 1; i >= 0; i--) {
      const f = this.effets[i]; f.age += dt;
      if (f.age >= f.vie) { this.effets.splice(i, 1); continue; }
      if (ne >= 160) continue;
      const t = f.age / f.vie, s = f.taille * (0.35 + 0.65 * Math.sqrt(t)), a = (1 - t) * (1 - t);
      m.compose(this.v.set(f.x, f.y, f.z), this.cam.quaternion, this.ech.set(s, s, s)); this.eclats.setMatrixAt(ne, m);   // toujours face a la camera this.eclats.setColorAt(ne, this.coul.setRGB(f.c[0] * a, f.c[1] * a, f.c[2] * a)); ne++;
    }
    this.eclats.count = ne; this.eclats.instanceMatrix.needsUpdate = true; this.eclats.instanceColor.needsUpdate = true;

    // rayon du canon principal
    if (this.faisceau.visible) {
      this.faisceauAge += dt; const t = this.faisceauAge / 1.3;
      if (t >= 1) this.faisceau.visible = false;
      else { const r = ECO.canonLargeur * (0.25 + 0.75 * (1 - t)); this.faisceau.scale.set(r, r, this.faisceau.userData.L); this.faisceau.material.opacity = 1 - t; }
    }

    // fantome de construction
    const f = etat.fantome;
    if (f) {
      const [w, h] = BATS[f.type].taille;
      this.fantome.visible = true; this.fantome.scale.set(w * CELL, 3, h * CELL); this.fantome.position.set((f.cx + w / 2) * CELL, 1.6, (f.cz + h / 2) * CELL);
      this.fantome.material.color.setHex(f.ok ? 0x40ff80 : 0xff4030);
    } else this.fantome.visible = false;

    this.r.render(this.scene, this.cam);
  }
}
