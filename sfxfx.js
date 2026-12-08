// sfxfx.js — two effects run once over each recorded sound effect as it loads, so stock recordings come out warmer and wider.
// Both are ports of RNBO codebox effects from github.com/Sousastep/sousa_fx_generator:
//   tape    JClones_TapeHead: a soft-clipped resonator (the tape "head bump"). Original JSFX (c) JClones, MIT License
//           (github.com/JClones/JSFXClones).
//   chorus  chorus_bbd_compander_juno: two bucket-brigade delays swept in opposite directions, with a compander round them.
//           Mono in, stereo out. RNBO's onepole/phasor/cubicinterp objects are stood in for by the plain versions below.
// A sound asks for them in assets/sfx/manifest.json:  "fx": ["tape", "chorus"]
// Neither was tuned by ear. The result is levelled back to the peak it came in at, and a sound that comes out broken
// (not a number, or silent) is left as it was.

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => (x < -1 ? -1 : x > 1 ? 1 : x * 1.5 - x * x * x * 0.5);

// ---------- tape head. drive 1..10, trim in dB, color 0 normal | 1 medium | 2 bright
function tape(x, sr, { drive = 3.5, trim = -3, color = 0, clip = true } = {}) {
  const out = new Float32Array(x.length);
  const driveK = Math.pow(10, (drive - 1) / 9) * 0.8, trimK = Math.pow(10, trim / 20) * 0.7;
  const freq = color >= 1.5 ? 5000 : color >= 0.5 ? 3680 : 2100;
  const k1 = 5 / 7, k2 = 2 * Math.sin(freq * Math.PI / sr), k3 = -1.4 * k2;
  const g3 = -Math.pow(10, (sr >= 88200 ? 2 : 1.4) * 3 / 20) * k1;
  let y1 = 0, y2 = 0, y3 = 0;
  for (let i = 0; i < x.length; i++) {
    const s = clip ? clamp(x[i], -1, 1) : x[i];
    y1 += y2 * k2; y3 = y1 * k1 + y2 - s; y2 += y3 * k3;
    const y = ((clip ? clamp(y3, -1, 1) : y3) * g3 + smooth(y1 * driveK) + smooth(y2 * driveK)) * trimK;
    out[i] = clip ? clamp(y, -1, 1) : y;
  }
  return out;
}

// ---------- bucket-brigade chorus. phase: where the sweep starts (0..1), so each sound sits a little differently
function chorus(x, sr, { rate = 0.55, depth = 0.6, delayMs = 3.6, morph = 0.35, compand = 0.55, warmth = 0.45, mix = 0.5, phase = 0 } = {}) {
  const N = x.length, L = new Float32Array(N), R = new Float32Array(N);
  const bufL = new Float32Array(4096), bufR = new Float32Array(4096); let w = 0;
  let cEnvL = 0.1, cPrevL = 0, cEnvR = 0.1, cPrevR = 0, eEnvL = 0.1, eEnvR = 0.1;
  const lp = () => { let y = 0; return (v, fc) => (y += (1 - Math.exp(-2 * Math.PI * fc / sr)) * (v - y)); };
  const aa1L = lp(), aa2L = lp(), aa1R = lp(), aa2R = lp(), rc1L = lp(), rc2L = lp(), rc1R = lp(), rc2R = lp();
  let dxL = 0, dyL = 0, dxR = 0, dyR = 0, p1 = phase % 1, p2 = (phase * 1.7) % 1;
  const tri = (p) => 2 * (p < 0.5 ? 2 * p : 2 - 2 * p) - 1, lerp = (t, a, b) => a + t * (b - a);
  const cubic = (a, q, r, s, t) => { const a2 = a * a, f0 = t - s - q + r; return f0 * a * a2 + (q - r - f0) * a2 + (s - q) * a + r; };
  const rectA = 1 - Math.exp(-1 / (0.025 * sr));
  const nom = clamp(delayMs, 1.5, 15) * 0.001, stages = 512, fClock0 = stages / (2 * nom), mod = clamp(depth, 0, 1) * 0.48;
  const avgA = 1 / clamp(nom * sr, 16, 2000); let tdL = nom * sr, tdR = nom * sr;
  const drive = 1 + warmth * 0.85, bias = warmth * 0.08, tb = Math.tanh(bias);
  const dry = Math.cos(mix * 0.5 * Math.PI), wet = Math.sin(mix * 0.5 * Math.PI);
  const tap = (buf, td) => { let rp = w - clamp(td, 2, 4090); while (rp < 0) rp += 4096; const i = Math.floor(rp);
    return cubic(rp - i, buf[(i - 1 + 4096) & 4095], buf[i & 4095], buf[(i + 1) & 4095], buf[(i + 2) & 4095]); };
  for (let n = 0; n < N; n++) {
    const s = x[n];
    // compressor before the delay line
    cEnvL += (Math.abs(cPrevL) - cEnvL) * rectA; cEnvR += (Math.abs(cPrevR) - cEnvR) * rectA;
    const inL = lerp(compand, s, s * 0.72 / clamp(Math.sqrt(cEnvL + 0.0004), 0.12, 3.5));
    const inR = lerp(compand, s, s * 0.72 / clamp(Math.sqrt(cEnvR + 0.0004), 0.12, 3.5));
    cPrevL = inL; cPrevR = inR;
    // two triangle sweeps, left and right pulling in opposite directions
    p1 = (p1 + rate / sr) % 1; p2 = (p2 + (rate * 1.618 + 0.45) / sr) % 1;
    const t1 = tri(p1), t2 = tri(p2);
    const lfoL = lerp(morph, t1, 0.65 * t1 + 0.35 * t2), lfoR = lerp(morph, -t1, -0.65 * t1 + 0.35 * t2);
    const fcL = Math.max(fClock0 * (1 + mod * lfoL), 6000), fcR = Math.max(fClock0 * (1 + mod * lfoR), 6000);
    tdL += (stages * sr / (2 * fcL) - tdL) * avgA; tdR += (stages * sr / (2 * fcR) - tdR) * avgA;
    const cutL = clamp(fcL * (0.42 - 0.18 * warmth), 1800, 18000), cutR = clamp(fcR * (0.42 - 0.18 * warmth), 1800, 18000);
    bufL[w] = (Math.tanh(aa2L(aa1L(inL, cutL), cutL) * drive + bias) - tb) / drive;
    bufR[w] = (Math.tanh(aa2R(aa1R(inR, cutR), cutR) * drive - bias) + tb) / drive;
    const dL = tap(bufL, tdL), dR = tap(bufR, tdR); w = (w + 1) & 4095;
    const rL = rc2L(rc1L(dL, cutL * 0.9), cutL * 0.9), rR = rc2R(rc1R(dR, cutR * 0.9), cutR * 0.9);
    // expander after it
    eEnvL += (Math.abs(rL) - eEnvL) * rectA; eEnvR += (Math.abs(rR) - eEnvR) * rectA;
    const xL = lerp(compand, rL, rL * clamp(Math.sqrt(eEnvL + 0.0004) * 1.42, 0.1, 3));
    const xR = lerp(compand, rR, rR * clamp(Math.sqrt(eEnvR + 0.0004) * 1.42, 0.1, 3));
    const wL = xL - dxL + 0.995 * dyL; dxL = xL; dyL = wL;
    const wR = xR - dxR + 0.995 * dyR; dxR = xR; dyR = wR;
    L[n] = dry * s + wet * wL; R[n] = dry * s + wet * wR;
  }
  return [L, R];
}

const peakOf = (...chs) => { let p = 0; for (const c of chs) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (!(v <= p)) p = v; } return p; };

// Run the named effects over a decoded sound and hand back a new one (stereo once the chorus has been through it).
export function applyFx(ctx, buf, fx, seed = 0) {
  if (!fx || !fx.length) return buf;
  try {
    const sr = buf.sampleRate, tail = fx.includes('chorus') ? Math.round(sr * 0.03) : 0;
    const mono = new Float32Array(buf.length + tail);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels; }
    const inPeak = peakOf(mono); if (!(inPeak > 0)) return buf;
    let chs = [mono];
    for (const name of fx) {
      if (name === 'tape') chs = chs.map((c) => tape(c, sr));
      else if (name === 'chorus') { const m = chs.length > 1 ? chs[0].map((v, i) => (v + chs[1][i]) / 2) : chs[0]; chs = chorus(m, sr, { phase: (seed * 0.37) % 1 }); }
    }
    const outPeak = peakOf(...chs);
    if (!(outPeak > 1e-4) || !isFinite(outPeak)) return buf;                      // broken: keep the recording as it was
    const g = inPeak / outPeak, fade = Math.min(chs[0].length, Math.round(sr * 0.004));
    const out = ctx.createBuffer(chs.length, chs[0].length, sr);
    chs.forEach((c, k) => { for (let i = 0; i < c.length; i++) c[i] *= g; for (let i = 0; i < fade; i++) c[c.length - 1 - i] *= i / fade; out.copyToChannel(c, k); });
    return out;
  } catch (e) { return buf; }
}
