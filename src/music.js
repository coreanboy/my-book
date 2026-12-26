// 노트북에서 바로 돌아가는 장면 음악 작곡기. 녹음된 소리를 쓰지 않고 모든 음을 계산해서 만듭니다.
import { rng } from './sketch.js';
export const RATE = 32000;
export const INSTRUMENTS = ['피아노', '가야금', '대금', '첼로', '현악', '오르골'];
// root는 으뜸음(0=도), mode는 음계, 나머지는 0~1
export const MOODS = {
  평온: { words: '고요 평온 평화 햇살 산책 바람 따뜻 편안 미소 아침 정원 차분 나른 봄 잔잔 포근', root: 5, mode: 'lydian', bpm: 66, energy: .3, tension: .1, lead: '피아노', bass: '현악' },
  기쁨: { words: '기쁨 기쁘 웃음 웃었 축제 춤 노래 신나 반짝 행복 환호 설레 설렘 즐거 아이들 잔치', root: 7, mode: 'major', bpm: 108, energy: .7, tension: .1, lead: '오르골', bass: '첼로' },
  그리움: { words: '그리움 그리워 그립 추억 옛날 고향 기억 편지 사진 떠올 어린 시절 어머니 할머니 보고 싶', root: 2, mode: 'minor', bpm: 64, energy: .35, tension: .25, lead: '피아노', bass: '첼로' },
  쓸쓸함: { words: '쓸쓸 외로 외롭 혼자 홀로 빈 겨울 낙엽 텅 비 내리 어둑 침묵 저녁 눈발 적막', root: 9, mode: 'minor', bpm: 56, energy: .2, tension: .3, lead: '대금', bass: '현악' },
  슬픔: { words: '슬픔 슬프 눈물 울었 울음 죽음 죽었 이별 장례 떠났 잃 통곡 흐느 아픔 무덤 상실', root: 0, mode: 'minor', bpm: 52, energy: .3, tension: .35, lead: '첼로', bass: '현악' },
  긴장: { words: '긴장 어둠 비명 쫓 숨죽 칼 총 피 두려 공포 발소리 도망 위험 그림자 떨리 문틈 심장 살인', root: 4, mode: 'phrygian', bpm: 92, energy: .65, tension: .9, lead: '첼로', bass: '첼로' },
  신비: { words: '신비 꿈 달빛 별 안개 숲 마법 전설 요정 신화 비밀 환상 은하 우주 용 주문 보랏빛', root: 6, mode: 'dorian', bpm: 70, energy: .35, tension: .45, lead: '오르골', bass: '현악' },
  웅장함: { words: '전쟁 군대 깃발 왕 장군 함성 폭풍 산맥 바다 승리 영웅 운명 북소리 대륙 진군 제국', root: 2, mode: 'dorian', bpm: 88, energy: .95, tension: .5, lead: '현악', bass: '첼로' },
  고풍: { words: '한옥 기와 마루 선비 붓 먹 한복 궁 가마 주막 나루 서당 도포 장터 대청 초가 임금', root: 7, mode: 'pentatonic', bpm: 60, energy: .35, tension: .15, lead: '가야금', bass: '대금' },
};
const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], pentatonic: [0, 2, 5, 7, 9] };
const CHORDS = { major: [[0, 4, 5, 3], [0, 5, 3, 4]], minor: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 4]], dorian: [[0, 3, 0, 6], [0, 2, 3, 0]], phrygian: [[0, 1, 0, 6], [0, 1, 3, 1]], lydian: [[0, 1, 0, 4], [0, 4, 1, 0]], pentatonic: [[0, 3, 1, 0], [0, 2, 3, 0]] };

// 글에서 분위기를 읽습니다. 인터넷이나 AI 키가 없어도 동작합니다.
export function readMood(text) {
  const scores = Object.entries(MOODS).map(([name, m]) => {
    const found = m.words.split(' ').filter(w => new RegExp(w.length === 1 ? `(^|[\\s“"‘'])${w}([을를이가은는도의에로와과]|[\\s.,!?…”"’']|$)` : w).test(text));
    return { name, found, n: found.length };
  }).sort((a, b) => b.n - a.n);
  return scores[0].n ? scores[0] : { name: '평온', found: [], n: 0 };
}
export const scoreFor = (mood, seed) => { const { words, ...p } = MOODS[mood]; return { kind: 'score', title: mood, mood, seed, ...p }; };

export function cleanScore(s, seed) {
  const n = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, mood = MOODS[s?.mood] ? s.mood : '평온', d = MOODS[mood];
  return { kind: 'score', title: String(s?.title || mood).slice(0, 40), mood, seed: seed ?? (s.seed | 0), root: Math.round(n(s?.root, 0, 11, d.root)), mode: SCALES[s?.mode] ? s.mode : d.mode, bpm: Math.round(n(s?.bpm, 44, 140, d.bpm)), energy: n(s?.energy, 0, 1, d.energy), tension: n(s?.tension, 0, 1, d.tension), lead: INSTRUMENTS.includes(s?.lead) ? s.lead : d.lead, bass: INSTRUMENTS.includes(s?.bass) ? s.bass : d.bass };
}

// 짧은 동기를 만들고 A-A'-B-A'' 구조로 발전시켜 16마디 악보를 씁니다.
export function compose(s) {
  const R = rng(s.seed || 1), sc = SCALES[s.mode], L = sc.length, beat = 60 / s.bpm, notes = [];
  const pitch = (deg, oct) => 12 * (oct + Math.floor(deg / L)) + sc[((deg % L) + L) % L] + s.root;
  const pick = a => a[Math.floor(R() * a.length)];
  const add = (inst, bar, at, len, midi, vel, pan = 0) => notes.push({ inst, t: (bar * 4 + at) * beat, d: len * beat, m: midi, v: vel, pan });
  const progA = pick(CHORDS[s.mode]), progB = pick(CHORDS[s.mode]).slice().reverse().map((c, i, a) => i === a.length - 1 ? (L > 5 ? 4 : 3) : c);
  const rhythms = s.energy > .55 ? [[1, .5, .5, 1, 1], [.5, .5, 1, .5, .5, 1], [1.5, .5, 1, 1]] : [[2, 1, 1], [3, 1], [1.5, .5, 2], [1, 1, 2]];
  const motif = [pick(rhythms), pick(rhythms)].map(r => { let d = pick([0, 2, 4]); return r.map(len => { const n = { len, d }; d += pick([-2, -1, -1, 1, 1, 2]); d = Math.max(-2, Math.min(7, d)); return n; }); });
  const third = L > 5 ? [0, 2, 4] : [0, 2, 3];
  for (let bar = 0; bar < 16; bar++) {
    const part = bar >> 2, chord = (part === 2 ? progB : progA)[bar % 4], last = bar === 15, c = last ? 0 : chord;
    const lift = [.65, .8, 1, .75][part], tones = third.map(t => c + t);
    // 화음: 넓게 깔리는 현
    if (part > 0 || s.energy > .5) tones.forEach((d, i) => add('현악', bar, 0, 4.3, pitch(d, i ? 5 : 4), .16 * lift, (i - 1) * .5));
    // 낮은 성부
    if (s.tension > .7) for (let b = 0; b < 8; b++) add(s.bass, bar, b * .5, .42, pitch(c, 3), (b % 4 ? .28 : .42) * lift);
    else { const o = s.bass === '대금' ? 5 : 3; add(s.bass, bar, 0, s.energy > .6 ? 2 : 4, pitch(c, o), (s.bass === '대금' ? .2 : .4) * lift, -.2); if (s.energy > .6) add(s.bass, bar, 2, 2, pitch(c + third[2], o), .32 * lift, -.2); }
    // 펼침 화음
    const arp = s.lead === '가야금' || s.mode === 'pentatonic' ? '가야금' : s.lead === '오르골' ? '오르골' : '피아노', dens = s.energy > .55 ? .5 : 1;
    if (!last && s.tension < .85) for (let b = part === 0 ? dens : 0, k = 0; b < 4; b += dens, k++) add(arp, bar, b, dens * 1.8, pitch([tones[0], tones[1], tones[2], tones[1] + (k % 8 > 3 ? L : 0)][k % 4], 4), (.17 + R() * .05) * lift, .35);
    // 가락
    if (last) add(s.lead, bar, 0, 4, pitch(0, 5), .5, 0);
    else if (!(part === 0 && bar < 1)) {
      let at = 0; const m = motif[bar % 2];
      for (const [i, n] of m.entries()) {
        let d = n.d + c * (part === 2 ? 1 : .5) | 0; if (part === 2) d += 2; if (part === 3 && i === m.length - 1) d += pick([-1, 0, 1]);
        if (at === 0) d = tones.reduce((a, t) => Math.abs(t - d) < Math.abs(a - d) ? t : a, tones[0]);
        const hum = (R() - .5) * .03; add(s.lead, bar, Math.max(0, at + hum), n.len * (bar % 4 === 3 && i === m.length - 1 ? 1.2 : .98), pitch(d, s.lead === '첼로' ? 4 : 5), (.46 + R() * .08) * lift, 0);
        at += n.len;
      }
    }
    // 북과 긴장음
    if (s.energy > .8 || s.tension > .7) { add('북', bar, 0, 1, 34, .75 * lift); if (part > 0) { add('북', bar, 2.5, 1, 38, .4 * lift); if (bar % 4 === 3) for (let b = 3; b < 4; b += .25) add('북', bar, b, .5, 38, .25 + b * .06); } }
    if (s.tension > .6 && bar % 4 === 2) add('현악', bar, 0, 8, pitch(1, 6), .06, .6);
  }
  return { notes, length: 64 * beat };
}

const hz = m => 440 * 2 ** ((m - 69) / 12);
function voice(ctx, out, n, noise) {
  const t = n.t + .05, g = ctx.createGain(), pan = ctx.createStereoPanner(); pan.pan.value = n.pan; g.connect(pan); pan.connect(out);
  const f = hz(n.m), end = (x, stop) => { x.start(t); x.stop(stop); };
  const osc = (type, freq, amp, stop, dest = g) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.value = freq; a.gain.value = amp; o.connect(a); a.connect(dest); end(o, stop); return [o, a]; };
  if (n.inst === '피아노' || n.inst === '오르골') {
    const box = n.inst === '오르골', dec = box ? 1.6 : Math.max(.8, 3.6 - (n.m - 40) * .045), stop = t + dec * 1.2;
    const parts = box ? [[1, 1], [3.01, .22], [5.4, .1]] : [[1, 1], [2.001, .45], [3.003, .22], [4.01, .1], [5.02, .05]];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.v * (box ? .5 : .62), t + .004); 
    const release = box ? stop : Math.min(stop, t + n.d + .9);
    for (const [k, a] of parts) { const [, ag] = osc('sine', f * k * (box ? 2 : 1), a, release); ag.gain.setValueAtTime(a, t); ag.gain.exponentialRampToValueAtTime(a * .001, t + dec / (1 + (k - 1) * .4)); }
    g.gain.setValueAtTime(n.v * (box ? .5 : .62), Math.max(t + .01, release - .6)); g.gain.linearRampToValueAtTime(0, release);
  } else if (n.inst === '가야금') {
    // 뜯는 줄: 짧은 잡음이 줄 안에서 되돌며 잦아드는 소리를 직접 계산합니다.
    const len = Math.floor(ctx.sampleRate * 2.2), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), per = ctx.sampleRate / f, N = Math.floor(per - .5), frac = per - .5 - N;
    const ring = new Float32Array(N + 1), R = rng(n.m * 77 + (n.t * 100 | 0)); let lp = 0; for (let i = 0; i <= N; i++) { lp += (R() * 2 - 1 - lp) * .55; ring[i] = lp; }
    let prev = 0, idx = 0; for (let i = 0; i < len; i++) { const a = ring[idx], b = ring[(idx + 1) % (N + 1)], cur = a + (b - a) * (1 - frac), v = (cur + prev) * .4985; prev = cur; d[i] = cur; ring[idx] = v; idx = (idx + 1) % (N + 1); }
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(g);
    // 농현: 음을 살짝 눌러 떱니다.
    if (n.d > 1) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = 5; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(14, t + .7); l.connect(a); a.connect(src.detune); end(l, t + 2.1); }
    g.gain.setValueAtTime(n.v * 1.5, t); g.gain.setValueAtTime(n.v * 1.5, t + 1.6); g.gain.linearRampToValueAtTime(0, t + 2.1); end(src, t + 2.15);
  } else if (n.inst === '북') {
    const [o] = osc('sine', f * 2.2, 1, t + .7); o.frequency.exponentialRampToValueAtTime(f, t + .09);
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), a = ctx.createGain(); src.buffer = noise; lp.type = 'lowpass'; lp.frequency.value = 420; a.gain.setValueAtTime(.5, t); a.gain.exponentialRampToValueAtTime(.001, t + .12); src.connect(lp); lp.connect(a); a.connect(g); end(src, t + .15);
    g.gain.setValueAtTime(n.v * .8, t); g.gain.exponentialRampToValueAtTime(.001, t + .65);
  } else {
    const flute = n.inst === '대금', cello = n.inst === '첼로', atk = flute ? .09 : cello ? Math.min(.12, n.d * .3) : Math.min(.7, n.d * .3), rel = flute ? .25 : cello ? .3 : 1, stop = t + n.d + rel;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = flute ? 2600 : cello ? Math.min(2400, f * 6) : Math.min(2600, f * 4); lp.connect(g);
    const vib = ctx.createOscillator(), va = ctx.createGain(); vib.frequency.value = flute ? 4.6 : 5.3; va.gain.setValueAtTime(0, t); va.gain.linearRampToValueAtTime(flute ? 18 : 9, t + Math.min(.8, n.d * .7)); vib.connect(va); end(vib, stop);
    const os = flute ? [osc('sine', f, .8, stop, lp), osc('triangle', f * 2, .13, stop, lp), osc('sine', f * 3, .06, stop, lp)] : cello ? [osc('sawtooth', f, .34, stop, lp), osc('triangle', f * 1.002, .4, stop, lp)] : [-7, 6].map(c => { const o = osc('sawtooth', f, .3, stop, lp); o[0].detune.value = c; return o; });
    os.forEach(([o]) => va.connect(o.detune));
    if (flute) { const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), a = ctx.createGain(); src.buffer = noise; src.loop = true; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 1.2; a.gain.value = .1; src.connect(bp); bp.connect(a); a.connect(g); end(src, stop); }
    const v = n.v * (flute ? .55 : cello ? .75 : .8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + atk); g.gain.linearRampToValueAtTime(v * .8, t + Math.max(atk + .01, n.d)); g.gain.linearRampToValueAtTime(0, stop);
  }
}
export async function render(score) {
  const { notes, length } = compose(score), tail = 3, ctx = new OfflineAudioContext(2, Math.ceil((length + tail) * RATE), RATE), R = rng(9);
  const noise = ctx.createBuffer(1, RATE, RATE); noise.getChannelData(0).forEach((_, i, a) => a[i] = R() * 2 - 1);
  const ir = ctx.createBuffer(2, RATE * 2.4, RATE); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { l += (R() * 2 - 1 - l) * .45; d[i] = l * (1 - i / d.length) ** 2.6; } }
  const bus = ctx.createGain(), rev = ctx.createConvolver(), wet = ctx.createGain(), comp = ctx.createDynamicsCompressor(); rev.buffer = ir; wet.gain.value = .42; comp.threshold.value = -16; comp.ratio.value = 3;
  bus.connect(comp); bus.connect(rev); rev.connect(wet); wet.connect(comp); comp.connect(ctx.destination);
  notes.forEach(n => voice(ctx, bus, n, noise));
  const buf = await ctx.startRendering(); let peak = 0;
  for (let c = 0; c < 2; c++) for (const v of buf.getChannelData(c)) peak = Math.max(peak, Math.abs(v));
  const fade = RATE * 2; for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .82 / (peak || 1) * Math.min(1, (d.length - i) / fade); }
  return buf;
}
export async function toMp3(buf) {
  const { Mp3Encoder } = await import('@breezystack/lamejs'), enc = new Mp3Encoder(2, buf.sampleRate, 96), out = [];
  const pcm = c => { const d = buf.getChannelData(c), o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) o[i] = Math.max(-1, Math.min(1, d[i])) * 32767; return o; };
  const l = pcm(0), r = pcm(1);
  for (let i = 0; i < l.length; i += 1152) { out.push(new Uint8Array(enc.encodeBuffer(l.subarray(i, i + 1152), r.subarray(i, i + 1152)))); if (i % (1152 * 200) === 0) await new Promise(f => setTimeout(f)); }
  out.push(new Uint8Array(enc.flush())); return new Blob(out, { type: 'audio/mpeg' });
}
