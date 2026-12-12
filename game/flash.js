// Each 14-second interval contains at most one pulse. Jitter stays well
// inside the interval so that the cloud direction changes only in darkness.
export function lightningAt(time, rain) {
  if (rain <= 0.7) return 0;
  const interval = Math.floor(time / 14);
  const center = interval === 0 ? 8.5 : 7.1 + 3.1 * Math.sin(interval * 4.39 + .82);
  const offset = time - interval * 14 - center;
  const distance = offset < 0 ? -offset / .22 : offset / .72;
  if (distance >= 1) return 0;
  const drizzle = Math.min(1,(rain - .7) / .3);
  const power = .31 + .064 * Math.cos(interval * 1.97);
  const falloff = 1 - distance * distance * (3 - 2 * distance);
  return power * falloff * drizzle * drizzle * (3 - 2 * drizzle);
}
