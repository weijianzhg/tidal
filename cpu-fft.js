// Same unnormalised inverse transform as the WebGPU path. The result arrays
// are reused, ready for a pair of 2D array texture uploads after each call.
export function createCPUFFT({ lengths, chop, data }, N = 128) {
  if (N < 2 || (N & (N - 1)) || data.length !== 4 * N * N * lengths.length) {
    throw new RangeError('FFT resolution must match the power-of-two spectrum grid');
  }
  const displacements = new Float32Array(data.length);
  const derivatives = new Float32Array(data.length);
  const result = { displacements, derivatives };
  const mask = N - 1, bits = Math.log2(N);
  const reverse = new Uint32Array(N);
  const twiddle = new Float64Array(2 * N);
  for (let i = 0; i < N; i++) reverse[i] = (reverse[i >> 1] >> 1) | ((i & 1) << (bits - 1));
  for (let half = 1; half < N; half *= 2) {
    for (let j = 0; j < half; j++) {
      const p = Math.PI * j / half;
      twiddle[2 * (half + j)] = Math.cos(p);
      twiddle[2 * (half + j) + 1] = Math.sin(p);
    }
  }

  // Keep one of each conjugate pair, skipping empty modes. Precompute the
  // bit-reversed destinations for both axes so no transpose is necessary.
  const entries = [];
  for (let layer = 0; layer < lengths.length; layer++) {
    const base = N * N * layer;
    const step = 2 * Math.PI / lengths[layer];
    for (let z = 0; z < N / 2; z++) {
      for (let x = 0; x < N; x++) {
        if (z === 0 && (x === 0 || x >= N / 2)) continue;
        const i = 4 * (base + z * N + x);
        const a = data[i], b = data[i + 1], c = data[i + 2], d = data[i + 3];
        if (!(a || b || c || d)) continue;
        const kx = (x < N / 2 ? x : x - N) * step, kz = z * step;
        const k = Math.hypot(kx, kz);
        entries.push(
          4 * (base + reverse[z] * N + reverse[x]),
          4 * (base + reverse[-z & mask] * N + reverse[-x & mask]),
          Math.sqrt(9.81 * k), a + c, d - b, b + d, a - c,
          chop[layer] * kx / k, chop[layer] * kz / k
        );
      }
    }
  }
  const modes = new Float64Array(entries);

  function transform(shift) {
    // Radix-2 butterflies across x, then across z in contiguous row blocks.
    const f = displacements;
    for (let half = 1; half < N; half *= 2) {
      const span = 4 * (half << shift);
      for (let start = 0; start < f.length; start += 2 * span) {
        for (let i = start; i < start + span; i += 4) {
          const j = i + span;
          const w = 2 * (half + ((i - start) >> (shift + 2)));
          const c = twiddle[w], s = twiddle[w + 1];
          const a = c * f[j] - s * f[j + 1], b = s * f[j] + c * f[j + 1];
          const u = c * f[j + 2] - s * f[j + 3], v = s * f[j + 2] + c * f[j + 3];
          f[j] = f[i] - a;
          f[j + 1] = f[i + 1] - b;
          f[j + 2] = f[i + 2] - u;
          f[j + 3] = f[i + 3] - v;
          f[i] += a;
          f[i + 1] += b;
          f[i + 2] += u;
          f[i + 3] += v;
        }
      }
    }
  }

  return function evaluate(time) {
    const f = displacements;
    f.fill(0);
    for (let m = 0; m < modes.length; m += 9) {
      const i = modes[m], j = modes[m + 1];
      const p = time * modes[m + 2], c = Math.cos(p), s = Math.sin(p);
      const re = modes[m + 3] * c + modes[m + 4] * s;
      const im = modes[m + 5] * c + modes[m + 6] * s;
      const qx = modes[m + 7], qz = modes[m + 8];
      // Pack X + iH and Z into two complex transforms. X and Z are i*q*H.
      f[i] = -(1 + qx) * im;
      f[i + 1] = (1 + qx) * re;
      f[j] = (1 - qx) * im;
      f[j + 1] = (1 - qx) * re;
      f[i + 2] = f[j + 2] = -qz * im;
      f[i + 3] = qz * re;
      f[j + 3] = -qz * re;
    }
    transform(0);
    transform(bits);

    for (let layer = 0; layer < lengths.length; layer++) {
      const base = layer * N * N;
      const scale = 0.5 * N / lengths[layer];
      for (let z = 0; z < N; z++) {
        const row = base + z * N;
        const prev = base + ((z - 1) & mask) * N;
        const next = base + ((z + 1) & mask) * N;
        for (let x = 0; x < N; x++) {
          const i = 4 * (row + x);
          const l = 4 * (row + ((x - 1) & mask)), r = 4 * (row + ((x + 1) & mask));
          const b = 4 * (prev + x), t = 4 * (next + x);
          f[i + 3] = 0;
          derivatives[i] = scale * (f[r + 1] - f[l + 1]);
          derivatives[i + 1] = scale * (f[t + 1] - f[b + 1]);
          derivatives[i + 2] = scale * (f[r] - f[l]);
          derivatives[i + 3] = scale * (f[t + 2] - f[b + 2]);
        }
      }
    }
    return result;
  };
}
