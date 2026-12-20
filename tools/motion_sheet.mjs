// Project sampled world transforms directly. No GPU, screenshots or source photos.
export function sheet(shots) {
  const cards = shots.map(({ name, k, v, detail, frame, lines, origin, soles, target, hand }, i) => {
    const project = (p) => [150 + (p.x - origin.x) * 0.77 + (p.z - origin.z) * 0.65, 208 - p.y];
    const path = (points) =>
      points
        .map((p) =>
          project(p)
            .map((x) => x.toFixed(1))
            .join(','),
        )
        .join(' ');
    const mark = (p, c) =>
      p ? '<circle cx="' + project(p)[0] + '" cy="' + project(p)[1] + '" r="4" fill="' + c + '"/>' : '';
    return `<g transform="translate(${(i % 4) * 314 + 8} ${Math.floor(i / 4) * 256 + 8})">
  <rect width="306" height="248" rx="8" fill="white"/>
  <text x="10" y="20">${name} · f${frame}</text>
  <path d="M8 208H298" stroke="#cd7754"/>
  ${lines.map((l) => `<polyline points="${path(l)}" stroke="#214568" stroke-width="4" stroke-linecap="round"/>`).join('')}
  ${soles.map((l) => `<polyline points="${path(l)}" fill="none" stroke="#067d74" stroke-width=".6"/>`).join('')}
  ${mark(target, '#ef7941')}${mark(hand, '#70b957')}
  <text x="10" y="239">${k} ${v.toFixed(2)} ${k === 'angular' ? '°/s' : 'cm'} · ${detail}</text></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1264" height="${Math.ceil(cards.length / 4) * 256 + 8}" font-family="sans-serif" font-size="14" fill="#193a54"><rect width="100%" height="100%" fill="#e5edf3"/>${cards.join('')}</svg>`;
}
