// Journal d'une partie du joueur automatique : node test/diag.mjs [graine] [duree] [passif]
import { Sim } from '../public/js/sim.js';
import { Bot } from '../public/js/bot.js';
import { TICK } from '../public/js/data.js';
const [graine = 7, duree = 2400, passif = 0] = process.argv.slice(2).map(Number);
const s = new Sim(graine), b = new Bot(s, { passif: !!passif });
const t0 = Date.now();
for (let i = 0; i < duree / TICK && s.etat === 'jeu'; i++) {
  b.agir(); s.step();
  if (i % 600 === 0) {
    const c = (f) => s.ents.filter(f).length;
    console.log(`${String(Math.round(s.t)).padStart(4)} s | minerai ${String(Math.round(s.minerai)).padStart(5)} | énergie ${s.eConso}/${s.eProd} | appareils ${c((e) => e.cat === 'unite')} | bâtiments ${c((e) => e.cat === 'bat' && e.camp === 0)} | frelons ${c((e) => e.type === 'frelon')} bourdons ${c((e) => e.type === 'bourdon')} nids ${c((e) => e.type === 'nid')} | Citadelle ${Math.round(s.citadelle.pv)} | Nid-mère ${Math.round(s.nidMere.pv)} | vague ${s.ia.vague}`);
  }
}
console.log(s.etat, Math.round(s.t), 's', JSON.stringify(s.stats), `${Date.now() - t0} ms`);
console.log(b.journal.join('\n'));
