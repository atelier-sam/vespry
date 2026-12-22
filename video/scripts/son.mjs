#!/usr/bin/env node
/**
 * Bande-son de la vidéo : musique chiptune et bruitages, synthétisés ici, note par note.
 * Rien n'est emprunté : trois voies comme une console 8 bits (deux carrés, un triangle)
 * et un bruit. Sortie : public/audio/bande-son.wav (44,1 kHz, 16 bits, stéréo).
 *
 * Les débuts de scène sont lus dans src/Intro.tsx (SCENES, WIPE) : si une scène change
 * de durée, le son suit. Les instants À L'INTÉRIEUR d'une scène (salon coché, plantage…)
 * reprennent les constantes des fichiers de scène, citées à chaque ligne.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const intro = readFileSync(join(root, 'src/Intro.tsx'), 'utf8');
const scenes = Object.fromEntries([...intro.match(/SCENES = \{([^}]+)\}/)[1].matchAll(/(\w+): (\d+)/g)].map(([, k, v]) => [k, Number(v)]));
const WIPE = Number(intro.match(/WIPE = (\d+)/)[1]);
const FPS = 30;
const start = {};
let acc = 0;
for (const [k, d] of Object.entries(scenes)) { start[k] = acc; acc += d - WIPE; }
const TOTAL_FRAMES = acc + WIPE;
const SR = 44100;
const N = Math.ceil((TOTAL_FRAMES / FPS) * SR) + SR; // une seconde de marge pour les échos
const music = new Float32Array(N);
const sfx = new Float32Array(N);
const sec = (frame) => frame / FPS;

// ---------------------------------------------------------------- oscillateurs
const frac = (x) => x - Math.floor(x);
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const pulse = (f, t, duty) => (frac(f * t) < duty ? 1 : -1);
/** Triangle en 16 marches, comme la voie triangle d'une NES. */
const tri = (f, t) => Math.round((4 * Math.abs(frac(f * t) - 0.5) - 1) * 8) / 8;
let lfsr = 1;
const noise = () => { const bit = (lfsr ^ (lfsr >> 1)) & 1; lfsr = (lfsr >> 1) | (bit << 14); return lfsr & 1 ? 1 : -1; };

/** Écrit une note dans un tampon : enveloppe attaque / déclin / maintien / relâche. */
function note(buf, t0, dur, { f, f2 = f, wave = 'pulse', duty = 0.5, vol = 0.2, a = 0.004, d = 0.08, s = 0.6, r = 0.06, vib = 0 }) {
  const i0 = Math.max(0, Math.floor(t0 * SR));
  const len = Math.floor((dur + r) * SR);
  for (let i = 0; i < len && i0 + i < buf.length; i += 1) {
    const t = i / SR;
    const k = Math.min(1, t / dur);
    const freq = (f + (f2 - f) * k) * (1 + vib * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.15));
    let env;
    if (t < a) env = t / a;
    else if (t < a + d) env = 1 - (1 - s) * ((t - a) / d);
    else if (t < dur) env = s;
    else env = s * (1 - (t - dur) / r);
    const tt = t0 + t;
    const x = wave === 'tri' ? tri(freq, tt) : wave === 'noise' ? noise() : pulse(freq, tt, duty);
    buf[i0 + i] += x * env * vol;
  }
}

// ---------------------------------------------------------------- musique
const BPM = 120;
const BEAT = 60 / BPM; // 0,5 s = 15 images : les débuts de scène tombent presque sur les mesures
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // la mineur, fa, do, sol
const LEAD_A = [[76, null, 81, null, 84, 83, 81, null], [84, null, 81, null, 77, null, 81, 84], [79, null, 76, null, 79, 81, 79, 76], [74, null, 79, null, 83, null, 81, null]];
const LEAD_B = [[81, null, 84, null, 88, null, 86, 84], [81, null, null, null, 84, null, 81, null], [79, null, 76, null, 72, null, 76, 79], [83, null, null, null, 81, null, null, null]];

// Le plantage coupe la musique ; la reprise la relance (Crash.tsx : CRASH = 100, BACK = 172).
const crashAt = sec(start.crash + 100);
const backAt = sec(start.crash + 172);
const endAt = sec(TOTAL_FRAMES);
const silent = (t) => t >= crashAt && t < backAt;

/** Joue une mesure (bar = index global) à partir de t0, avec les voies demandées. */
function bar(t0, idx, { lead, arp = true, bass = true, drums = 0, vol = 1 }) {
  const ch = CHORDS[idx % 4];
  // Arpège en doubles croches, discret.
  if (arp) for (let k = 0; k < 16; k += 1) {
    const t = t0 + (k * BEAT) / 4;
    if (silent(t) || t >= endAt) continue;
    const m = [ch[0], ch[1], ch[2], ch[0] + 12][k % 4] + 12;
    note(music, t, BEAT / 4 - 0.02, { f: mtof(m), duty: 0.125, vol: 0.045 * vol, d: 0.05, s: 0.35, r: 0.03 });
  }
  // Basse au triangle.
  if (bass) [0, 0, 7, 12].forEach((dv, k) => {
    const t = t0 + k * BEAT;
    if (silent(t) || t >= endAt) return;
    note(music, t, BEAT * 0.8, { f: mtof(ch[0] - 12 + dv), wave: 'tri', vol: 0.16 * vol, d: 0.1, s: 0.7, r: 0.05 });
  });
  // Batterie au bruit : charleston à contretemps, caisse claire sur 2 et 4.
  if (drums) for (let k = 0; k < 8; k += 1) {
    const t = t0 + (k * BEAT) / 2;
    if (silent(t) || t >= endAt) continue;
    if (k % 2 === 1) note(music, t, 0.03, { f: 1, wave: 'noise', vol: 0.05 * vol, a: 0.001, d: 0.02, s: 0.2, r: 0.02 });
    if (drums > 1 && (k === 2 || k === 6)) note(music, t, 0.09, { f: 1, wave: 'noise', vol: 0.09 * vol, a: 0.001, d: 0.06, s: 0.3, r: 0.05 });
  }
  // Mélodie au carré 25 %, avec un léger vibrato.
  if (lead) lead[idx % 4].forEach((m, k) => {
    if (m === null) return;
    const t = t0 + (k * BEAT) / 2;
    if (silent(t) || t >= endAt) return;
    let hold = 1;
    while (k + hold < 8 && lead[idx % 4][k + hold] === null) hold += 1;
    note(music, t, (hold * BEAT) / 2 - 0.03, { f: mtof(m), duty: 0.25, vol: 0.085 * vol, d: 0.12, s: 0.55, r: 0.08, vib: 0.006 });
  });
}

const BAR = BEAT * 4;
const bars = Math.ceil(endAt / BAR);
const resumeBar = Math.ceil(backAt / BAR - 0.05);
const endingBar = Math.round(sec(start.ending) / BAR);
for (let b = 0; b < bars; b += 1) {
  const t0 = b * BAR;
  if (b < 2) bar(t0, b, { lead: null, bass: false, drums: 0, vol: 0.9 }); // la nuit tombe : l'arpège seul
  else if (b < 4) bar(t0, b, { lead: LEAD_A, drums: 1 });
  else if (t0 < crashAt) bar(t0, b, { lead: LEAD_A, drums: 2 });
  else if (b < resumeBar) bar(t0, b, { lead: null, arp: false, bass: false });
  else if (b < endingBar) bar(t0, b, { lead: LEAD_B, drums: 2 });
  else if (b < bars - 1) bar(t0, b, { lead: b % 2 ? LEAD_B : LEAD_A, drums: 1, vol: 0.9 });
}
// Accord final tenu sur le nom, qui s'éteint avec l'image.
const lastT = sec(start.ending + 100);
for (const m of [57, 64, 69, 72]) note(music, lastT, endAt - lastT - 0.6, { f: mtof(m), duty: 0.25, vol: 0.05, a: 0.02, d: 0.4, s: 0.5, r: 0.6, vib: 0.004 });

// Pendant le plantage : un bourdon grave qui grésille.
note(music, crashAt + 0.3, backAt - crashAt - 0.4, { f: mtof(33), wave: 'tri', vol: 0.12, a: 0.2, d: 0.2, s: 0.8, r: 0.2 });

// ---------------------------------------------------------------- bruitages
const blip = (frame, m, vol = 0.12, dur = 0.05) => note(sfx, sec(frame), dur, { f: mtof(m), duty: 0.5, vol, a: 0.001, d: 0.03, s: 0.4, r: 0.03 });
const sweep = (frame, m1, m2, dur, vol = 0.1, duty = 0.5) => note(sfx, sec(frame), dur, { f: mtof(m1), f2: mtof(m2), duty, vol, a: 0.002, d: 0.05, s: 0.8, r: 0.04 });
const puff = (frame, vol = 0.05, dur = 0.04) => note(sfx, sec(frame), dur, { f: 1, wave: 'noise', vol, a: 0.002, d: dur, s: 0.1, r: 0.03 });
const thud = (frame, vol = 0.22) => note(sfx, sec(frame), 0.12, { f: mtof(45), f2: mtof(28), wave: 'tri', vol, a: 0.001, d: 0.1, s: 0.3, r: 0.05 });
const chime = (frame, base, vol = 0.09) => [0, 4, 7, 12].forEach((dv, k) => blip(frame + k * 2, base + dv, vol, 0.12));

// Ouverture (Opening.tsx) : battements d'ailes pendant la chute, atterrissage, lettres tapées.
for (let f = 8; f < 34; f += 3) puff(start.opening + f, 0.035);
thud(start.opening + 34);
for (let k = 1; k <= 6; k += 1) blip(start.opening + 44 + k * 3, 72 + [0, 2, 4, 7, 9, 12][k - 1], 0.07, 0.04);
sweep(start.opening + 66, 72, 84, 0.12, 0.05, 0.25);

// Tout le salon (History.tsx) : défilement, puis extinction (104) et rallumage (140).
for (let f = 12; f < 92; f += Math.max(2, Math.round(8 - f / 14))) puff(start.history + f, 0.018, 0.02);
sweep(start.history + 104, 76, 60, 0.25, 0.06);
chime(start.history + 140, 72, 0.06);

// Choisir et lancer (Pick.tsx : TICK_AT 22/34/46/58, HTML_AT 84, LAUNCH_AT 128).
[22, 34, 46, 58].forEach((f, k) => blip(start.pick + f, 79 + k * 2, 0.09));
blip(start.pick + 84, 88, 0.08);
chime(start.pick + 128, 76, 0.08);

// Plantage et reprise (Crash.tsx) : écriture, bruit de déchirure, chute de tension, reprise, fin.
for (let f = 10; f < 100; f += 5) blip(start.crash + f, 96, 0.018, 0.015);
for (let f = 100; f < 110; f += 1) puff(start.crash + f, 0.09, 0.03);
sweep(start.crash + 100, 72, 24, 0.6, 0.12, 0.5);
chime(start.crash + 172, 69, 0.08);
for (let f = 184; f < 248; f += 5) blip(start.crash + f, 96, 0.018, 0.015);
chime(start.crash + 248, 81, 0.09);

// Le .zip (Package.tsx) : arrivée, fichiers qui se déplient, cadenas.
thud(start.package + 16, 0.18);
for (let i = 0; i < 13; i += 1) blip(start.package + 22 + i * 4, 84 + (i % 5) * 2, 0.035, 0.025);
blip(start.package + 104, 64, 0.08, 0.04); blip(start.package + 107, 76, 0.06, 0.05);

// Sauvegardes (Backup.tsx) : une petite archive par jour.
for (let i = 0; i < 7; i += 1) blip(start.backup + 24 + (i + 1) * 12, 76 + [0, 2, 3, 5, 7, 8, 10][i], 0.05, 0.04);

// Fin (Ending.tsx) : ailes, atterrissage, le nom.
for (let f = 0; f < 64; f += 3) puff(start.ending + f, 0.03);
thud(start.ending + 64, 0.14);

// ---------------------------------------------------------------- mixage
/** Passe-bas d'un pôle : adoucit les carrés sans leur ôter leur grain. */
const lowpass = (buf, cutoff) => {
  const rc = 1 / (2 * Math.PI * cutoff);
  const al = 1 / SR / (rc + 1 / SR);
  let y = 0;
  for (let i = 0; i < buf.length; i += 1) { y += al * (buf[i] - y); buf[i] = y; }
};
lowpass(music, 6500);
lowpass(sfx, 9000);
// Écho léger sur la musique : la nuit, l'espace.
const D = Math.floor(0.375 * SR);
for (let i = D; i < music.length; i += 1) music[i] += music[i - D] * 0.22;

const L = new Int16Array(N * 2);
let peak = 0;
for (let i = 0; i < N; i += 1) peak = Math.max(peak, Math.abs(music[i] + sfx[i]));
const gain = Math.min(1, 0.89 / (peak || 1));
// Fondu de fin sur la dernière seconde.
const fadeFrom = (TOTAL_FRAMES / FPS - 1) * SR;
const fadeTo = (TOTAL_FRAMES / FPS) * SR;
for (let i = 0; i < N; i += 1) {
  const fade = i < fadeFrom ? 1 : Math.max(0, 1 - (i - fadeFrom) / (fadeTo - fadeFrom));
  // Légère largeur stéréo : la musique un peu à gauche, les bruitages un peu à droite.
  const m = music[i] * gain * fade;
  const x = sfx[i] * gain * fade;
  L[i * 2] = Math.round(Math.max(-1, Math.min(1, m * 1.0 + x * 0.85)) * 32767);
  L[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, m * 0.85 + x * 1.0)) * 32767);
}
const samples = Math.ceil((TOTAL_FRAMES / FPS) * SR);
const data = Buffer.from(L.buffer, 0, samples * 4);
const head = Buffer.alloc(44);
head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
head.write('data', 36); head.writeUInt32LE(data.length, 40);
mkdirSync(join(root, 'public/audio'), { recursive: true });
writeFileSync(join(root, 'public/audio/bande-son.wav'), Buffer.concat([head, data]));
console.log(`bande-son.wav : ${(samples / SR).toFixed(2)} s, ${TOTAL_FRAMES} images, gain ${gain.toFixed(2)}, scènes ${JSON.stringify(start)}`);
