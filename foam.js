// Tileable whitecap detail. RGBA = density, bubble films, droplets, velocity noise.
export function createFoamTexture() {
  const size = 512, count = size * size;
  const result = new Uint8Array(count * 4);
  let seed = 934567;
  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }
  const byte = x => Math.max(0, Math.min(255, 255 * x + 0.5)) | 0;

  // Periodic gradient noise, with a different phase for each octave.
  const gx = new Float32Array(65536), gy = new Float32Array(65536);
  for (let i = 0; i < gx.length; i++) {
    const a = 2 * Math.PI * random();
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  function noise(x, y, n) {
    x = x * (n / size) + n * 2.43;
    y = y * (n / size) + n * 1.89;
    const i = Math.floor(x), j = Math.floor(y);
    const a = i & (n - 1), b = (i + 1) & (n - 1);
    const c = (j & (n - 1)) << 8, d = ((j + 1) & (n - 1)) << 8;
    x -= i;
    y -= j;
    const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y);
    const top = (1 - u) * (gx[c + a] * x + gy[c + a] * y)
      + u * (gx[c + b] * (x - 1) + gy[c + b] * y);
    const bottom = (1 - u) * (gx[d + a] * x + gy[d + a] * (y - 1))
      + u * (gx[d + b] * (x - 1) + gy[d + b] * (y - 1));
    return (1 - v) * top + v * bottom;
  }
  const dx = new Float32Array(count), dy = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const x = i & 511, y = i >> 9;
    const u = noise(x, y, 8), v = noise(y + 81, -x, 8);
    const p = x + 39 * u, q = y + 39 * v;
    const w = noise(p, q, 32), h = noise(-q, p + 43, 32);
    dx[i] = 7 * u + 3 * w;
    dy[i] = 7 * v + 3 * h;
    result[i * 4] = byte(0.50 + 0.60 * noise(p, q, 4) + 0.44 * noise(p - 41, q, 8)
      + 0.34 * noise(p, q, 16) + 0.26 * w + 0.19 * noise(p, q, 64)
      + 0.13 * noise(p, q, 128) + 0.09 * noise(p, q, 256));
    result[i * 4 + 3] = byte(0.5 + 0.68 * v + 0.48 * noise(q, p, 16) + 0.27 * h);
    result[i * 4 + 2] = byte(0.20 * random());
  }

  // Weighted Voronoi cells give curved films. Splat each site into its local
  // neighbourhood, keeping the nearest two distances after a smooth warp.
  const first = new Float32Array(count).fill(600);
  const second = new Float32Array(count).fill(600);
  for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
    const cx = (i + random()) * 16, cy = (j + random()) * 16;
    const weight = 0.66 + 2.5 * random() ** 2;
    const extent = Math.ceil(Math.sqrt(600 / weight)) + 7;
    for (let y = Math.floor(cy) - extent; y <= cy + extent; y++) {
      const row = (y & 511) << 9;
      for (let x = Math.floor(cx) - extent; x <= cx + extent; x++) {
        const index = row + (x & 511);
        const u = x - cx + dx[index], v = y - cy + dy[index];
        const d = weight * (u * u + v * v);
        if (d < first[index]) {
          second[index] = first[index];
          first[index] = d;
        } else if (d < second[index]) second[index] = d;
      }
    }
  }
  for (let i = 0; i < count; i++) {
    const gap = Math.sqrt(second[i]) - Math.sqrt(first[i]);
    const thickness = 1.05 + result[4 * i] * 0.004;
    result[4 * i + 1] = byte(1 / (1 + (gap / thickness) ** 2));
  }

  // Small unconnected hollow bubbles and pinpricks of spray.
  for (let i = 0; i < 24000; i++) {
    const cx = random() * size, cy = random() * size;
    const radius = 0.12 + 2.2 * random() ** 4, value = 0.46 + 0.54 * random();
    const r = Math.ceil(radius + 1);
    for (let y = Math.floor(cy) - r; y <= cy + r; y++) {
      for (let x = Math.floor(cx) - r; x <= cx + r; x++) {
        const k = 4 * ((y & 511) * size + (x & 511)) + 2;
        const edge = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) - radius;
        result[k] = Math.max(result[k], byte(value * (1 - edge * edge * 1.5)));
      }
    }
  }
  return result;
}
