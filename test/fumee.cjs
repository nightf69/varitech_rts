// Essai dans un vrai navigateur (Chromium sans ecran) : node test/fumee.cjs [dossier des captures]
// Lance le serveur, charge le jeu, laisse jouer le joueur automatique en accelere, verifie qu'aucune erreur ne sort.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const racine = path.join(__dirname, '..'), sortie = process.argv[2] || path.join(racine, 'test', 'captures'), PORT = 7791;
(async () => {
  fs.mkdirSync(sortie, { recursive: true });
  const srv = spawn('node', [path.join(racine, 'serveur.mjs'), PORT, path.join(racine, process.env.DOSSIER || 'public')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 600));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const erreurs = [];
  let code = 0;
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 810 } });
    p.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    p.on('pageerror', (e) => erreurs.push(e.message));
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForFunction('window.jeu && (window.jeu.pret || window.jeu.erreur)', null, { timeout: 120000 });
    await p.screenshot({ path: path.join(sortie, '1_accueil.png') });
    await p.click('#lancer');
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(sortie, '2_depart.png') });
    // Gestes du joueur, avec de vrais evenements souris et clavier.
    const verifier = (ok, quoi) => { if (!ok) throw new Error(`geste raté : ${quoi}`); console.log(`ok  ${quoi}`); };
    const pas = (n) => p.evaluate((k) => { for (let i = 0; i < k; i++) window.jeu.sim.step(); }, n);
    const pts = await p.evaluate(() => { const j = window.jeu; return j.sim.ents.filter((e) => e.cat === 'unite').map((e) => j.rendu.ecran(e.x, e.alt + 1, e.z)); });
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    await p.mouse.move(Math.min(...xs) - 30, Math.min(...ys) - 30); await p.mouse.down();
    await p.mouse.move(Math.max(...xs) + 30, Math.max(...ys) + 30, { steps: 4 }); await p.mouse.up();
    verifier(await p.evaluate(() => window.jeu.etat.selection.size) === 4, 'cadre de sélection : 4 appareils');
    await p.keyboard.press('t'); await pas(40);
    verifier(await p.evaluate(() => window.jeu.sim.ents.filter((e) => e.cat === 'unite').every((e) => e.mode === 2)), 'touche T : les 4 appareils sont en Titan');
    await p.mouse.click(1000, 300, { button: 'right' });
    verifier(await p.evaluate(() => window.jeu.sim.ents.filter((e) => e.cat === 'unite').every((e) => e.ordre && e.ordre.t === 'aller')), 'clic droit : ordre de déplacement');
    await pas(60);
    await p.keyboard.press('c'); await pas(40);
    verifier(await p.evaluate(() => window.jeu.sim.ents.filter((e) => e.cat === 'unite').every((e) => e.mode === 0 && e.air)), 'touche C : retour en Chasseur');
    const nb = () => p.evaluate(() => window.jeu.sim.ents.filter((e) => e.cat === 'bat' && e.camp === 0).length);
    const avant = await nb();
    await p.click('#construire .bt:first-child');
    const lieu = await p.evaluate(() => { const j = window.jeu, c = j.sim.citadelle; return j.rendu.ecran(c.x + 10, 0, c.z - 34); });
    await p.mouse.move(lieu.x, lieu.y); await p.waitForTimeout(700); await p.mouse.click(lieu.x, lieu.y);
    verifier(await nb() === avant + 1, 'bouton Réacteur puis clic : bâtiment posé');
    await p.click('#produire .bt:first-child');
    verifier(await p.evaluate(() => window.jeu.sim.citadelle.file.length) === 1, 'bouton Faucon : un appareil en file');
    await p.keyboard.press('b'); await p.mouse.click(900, 200);
    verifier(await p.evaluate(() => window.jeu.sim.canon) > 0, 'touche B puis clic : le canon principal a tiré');
    await p.keyboard.press('Shift+Digit1'); await p.keyboard.press('Escape'); await p.keyboard.press('Digit1');
    verifier(await p.evaluate(() => window.jeu.etat.selection.size) === 4, 'groupe 1 : formé, vidé, rappelé');
    await p.waitForTimeout(800);
    await p.screenshot({ path: path.join(sortie, '2b_gestes.png') });

    // Le joueur automatique prend la main, en accelere, sans attendre l'affichage.
    const etat = await p.evaluate(async () => {
      const { Bot } = await import('./js/bot.js');
      const j = window.jeu, bot = new Bot(j.sim);
      j.etat.pause = true;
      const pas = (sec) => { for (let i = 0; i < sec * 20 && j.sim.etat === 'jeu'; i++) { bot.agir(); j.sim.step(); } };
      window.avance = pas;
      pas(200);
      return { t: j.sim.t, ents: j.sim.ents.length, etat: j.sim.etat };
    });
    await p.evaluate(() => { const j = window.jeu, u = j.sim.ents.filter((e) => e.cat === 'unite'); j.etat.selection = new Set(u.slice(0, 6).map((e) => e.id)); j.etat.pause = false; });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(sortie, '3_base.png') });
    const combat = await p.evaluate(() => {
      const j = window.jeu; j.etat.pause = true; window.avance(150); j.etat.selection.clear();
      const u = j.sim.ents.filter((e) => e.cat === 'unite'), n = j.sim.ents.filter((e) => e.camp === 1 && e.cat === 'nuee');
      // on regarde la ou appareils et creatures sont le plus proches
      let best = null, bd = 1e9;
      for (const a of u) for (const c of n) { const d = Math.hypot(a.x - c.x, a.z - c.z); if (d < bd) { bd = d; best = a; } }
      if (best) { j.rendu.vue.x = best.x; j.rendu.vue.z = best.z; j.rendu.vue.d = 80; }
      j.etat.pause = false;
      return { t: j.sim.t, unites: u.length, nuee: n.length, proche: bd };
    });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(sortie, '4_combat.png') });
    const fin = await p.evaluate(() => {
      const j = window.jeu; j.etat.pause = true; window.avance(2000); j.etat.pause = false;
      return { t: j.sim.t, etat: j.sim.etat, stats: j.sim.stats, images: j.images };
    });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: path.join(sortie, '5_fin.png') });
    console.log(JSON.stringify({ etat, combat, fin }));
    if (erreurs.length) { console.log('ERREURS :\n' + erreurs.join('\n')); code = 1; }
    else if (fin.etat !== 'victoire') { console.log('La partie ne finit pas par une victoire'); code = 1; }
    else console.log('ok : aucune erreur dans la console, partie jouée jusqu’à la victoire');
  } catch (e) { console.log('ECHEC :', e.message, '\n' + erreurs.join('\n')); code = 1; }
  await b.close(); srv.kill(); process.exit(code);
})();
