// Sons synthetises (WebAudio), sans fichier. Le contexte demarre au premier clic.
export class Audio {
  constructor() { this.ctx = null; this.muet = false; this.dernier = {}; }
  reveil() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    this.ctx = new C(); this.sortie = this.ctx.createGain(); this.sortie.gain.value = 0.25; this.sortie.connect(this.ctx.destination);
  }
  note(type, f0, f1, duree, volume, retard = 0) {
    const c = this.ctx, t = c.currentTime + retard, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duree);
    g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.001, t + duree);
    o.connect(g); g.connect(this.sortie); o.start(t); o.stop(t + duree + 0.02);
  }
  bruit(duree, volume, coupure) {
    const c = this.ctx, n = Math.floor(c.sampleRate * duree), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = 'lowpass'; f.frequency.value = coupure; g.gain.value = volume;
    s.connect(f); f.connect(g); g.connect(this.sortie); s.start();
  }
  jouer(nom) {
    if (!this.ctx || this.muet) return;
    const now = performance.now(), mini = { explosion: 90, alerte: 1500, clic: 60, ordre: 80, rayon: 300, pret: 300, pose: 100 }[nom] || 0;
    if (now - (this.dernier[nom] || 0) < mini) return;
    this.dernier[nom] = now;
    if (nom === 'clic') this.note('square', 660, 880, 0.05, 0.12);
    else if (nom === 'ordre') this.note('triangle', 520, 390, 0.08, 0.2);
    else if (nom === 'pose') { this.note('square', 180, 90, 0.18, 0.25); this.bruit(0.2, 0.3, 900); }
    else if (nom === 'pret') { this.note('triangle', 660, 660, 0.09, 0.22); this.note('triangle', 990, 990, 0.14, 0.22, 0.1); }
    else if (nom === 'alerte') { this.note('sawtooth', 440, 330, 0.22, 0.2); this.note('sawtooth', 440, 330, 0.22, 0.2, 0.3); }
    else if (nom === 'explosion') { this.bruit(0.5, 0.55, 700); this.note('sine', 110, 35, 0.4, 0.4); }
    else if (nom === 'rayon') { this.note('sawtooth', 90, 900, 0.5, 0.35); this.note('sine', 1400, 200, 1.1, 0.3, 0.4); this.bruit(1.2, 0.5, 2400); }
    else if (nom === 'victoire') [523, 659, 784, 1047].forEach((f, i) => this.note('triangle', f, f, 0.3, 0.3, i * 0.16));
    else if (nom === 'defaite') [392, 330, 262, 196].forEach((f, i) => this.note('sawtooth', f, f * 0.97, 0.4, 0.25, i * 0.22));
  }
}
