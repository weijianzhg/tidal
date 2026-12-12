// Deep-water spectrum in radians per metre. The inverse FFT uses exp(+ik·x)
// and no normalization. Each texel stores h0(k) and the conjugate of h0(-k).
const TAU = 2 * Math.PI;

function uniform(key) {
  // Stable per signed mode so the 128 and 256 grids share the same swell.
  key = Math.imul(key ^ (key >>> 16), 0x85ebca6b);
  key = Math.imul(key ^ (key >>> 13), 0xc2b2ae35);
  return (((key ^ (key >>> 16)) >>> 0) + 0.5) / 4294967296;
}

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Normalized cos^(2s)(theta/2) directional distribution.
function lobe(angle, s) {
  const x = Math.sin(angle), z = Math.cos(angle);
  let norm = 1 / TAU;
  for (let j = 1; j <= s; j++) norm *= 2 * j / (2 * j - 1);
  return (u, v) => norm * Math.pow(Math.max(0, (1 + x * u + z * v) * 0.5), s);
}

const wind = lobe(0.59, 9);
const ripples = lobe(0.59, 2);
const swell = lobe(-0.41, 18);
const crossing = lobe(-1.12, 6);

function packet(k, wavelength, width, rms) {
  const d = Math.log(k * wavelength / TAU) / width;
  return rms * rms * Math.exp(-0.5 * d * d) / (k * width * Math.sqrt(TAU));
}

function density(k, u, v) {
  // JONSWAP converted from angular frequency to radial wavenumber.
  const peak = TAU / 29;
  const d = (Math.sqrt(k / peak) - 1) / (k < peak ? 0.07 : 0.09);
  const boost = Math.pow(2.45, Math.exp(-0.5 * d * d));
  const sea = 0.0045 * boost * Math.exp(-1.25 * (peak / k) ** 2) / (k * k * k);
  const spread = smooth(peak, 7 * peak, k);
  return sea * ((1 - spread) * wind(u, v) + spread * ripples(u, v))
    + packet(k, 61, 0.24, 0.17) * swell(u, v)
    + packet(k, 8.5, 0.4, 0.052) * crossing(u, v);
}

export function createSpectrum(N = 256, seed = 712) {
  const lengths = [240, 48, 9.6];
  const chop = [1.5, 1.65, 1.3];
  const data = new Float32Array(4 * N * N * lengths.length);
  const modes = [];
  for (let layer = 0; layer < lengths.length; layer++) {
    const step = TAU / lengths[layer];
    const base = layer * N * N;
    for (let z = 0; z < N; z++) {
      const iz = z < N / 2 ? z : z - N;
      for (let x = 0; x < N; x++) {
        const ix = x < N / 2 ? x : x - N;
        const kx = ix * step, kz = iz * step;
        const k = Math.sqrt(kx * kx + kz * kz);
        if (k === 0 || k >= N * step * 0.47) continue;

        // Split variance smoothly across patches, tapering before Nyquist.
        const low = smooth(0.75, 1.2, k), high = smooth(3.75, 6, k);
        const weight = [1 - low, low - high, high][layer]
          * (1 - smooth(N * step * 0.3, N * step * 0.47, k));
        if (!weight) continue;

        // h0 evolves with +iωt so its travelling wave points along -k.
        const variance = weight * density(k, -kx / k, -kz / k) * step * step / k;
        const key = (layer << 20) + ((iz + 512) << 10) + ix + 512;
        const salt = Math.imul(seed, 0x9e3779b1) ^ key;
        const radius = Math.sqrt(-0.5 * variance * Math.log(uniform(salt)));
        const phase = TAU * uniform(salt ^ 0x57a7c189);
        const i = (base + z * N + x) * 4;
        data[i] = radius * Math.cos(phase);
        data[i + 1] = radius * Math.sin(phase);

        // A floating camera follows the long waves under its footprint.
        const response = k < 1 ? Math.exp(-((k / 0.59) ** 4)) : 0;
        if (radius * response > 1e-7) {
          modes.push(kx, kz, Math.sqrt(9.81 * k), chop[layer] / k,
            2 * response * data[i], 2 * response * data[i + 1]);
        }
      }
    }
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        const i = (base + z * N + x) * 4;
        const j = (base + ((N - z) % N) * N + (N - x) % N) * 4;
        data[i + 2] = data[j];
        data[i + 3] = -data[j + 1];
      }
    }
  }
  return { data, lengths, chop, sample: cameraSampler(new Float64Array(modes)) };
}

function cameraSampler(modes) {
  return function sample(x, z, time, amount = 1) {
    let u = x, v = z;
    // Recover the point below the camera with one Newton step, then use
    // the inverse Jacobian to convert its slopes to world space.
    for (let pass = 0; pass < 2; pass++) {
      let height = 0, gx = 0, gz = 0, shiftX = 0, shiftZ = 0;
      let xx = 1, xz = 0, zz = 1;
      for (let i = 0; i < modes.length; i += 6) {
        const kx = modes[i], kz = modes[i + 1];
        const p = kx * u + kz * v + modes[i + 2] * time;
        const c = Math.cos(p), s = Math.sin(p);
        const h = amount * (modes[i + 4] * c - modes[i + 5] * s);
        const g = -amount * (modes[i + 4] * s + modes[i + 5] * c);
        const lambda = modes[i + 3];
        height += h;
        gx += g * kx;
        gz += g * kz;
        shiftX += lambda * g * kx;
        shiftZ += lambda * g * kz;
        xx -= lambda * h * kx * kx;
        xz -= lambda * h * kx * kz;
        zz -= lambda * h * kz * kz;
      }
      const det = Math.max(0.1, xx * zz - xz * xz);
      if (pass === 1) {
        return { height, dx: (zz * gx - xz * gz) / det, dz: (xx * gz - xz * gx) / det };
      }
      u -= (zz * shiftX - xz * shiftZ) / det;
      v -= (xx * shiftZ - xz * shiftX) / det;
    }
  };
}
