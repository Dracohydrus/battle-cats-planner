/**
 * The game often lists one banner several times with overlapping dates. Joins those into one entry,
 * but only when the pool, rates and guarantees are identical, so a real difference is never hidden.
 */
export function mergeRepeats(banners) {
  const out = [];
  for (const b of [...banners].sort((x, y) => x.start.localeCompare(y.start) || x.id.localeCompare(y.id))) {
    const { id, start, end, text, ...rules } = b;
    const key = `${id.split('_')[1]}|${JSON.stringify(rules)}`;
    const held = out.find((o) => o.key === key && start <= o.banner.end);
    if (held) held.banner.end = end > held.banner.end ? end : held.banner.end;
    else out.push({ key, banner: { ...b } });
  }
  return out.map((o) => o.banner);
}
