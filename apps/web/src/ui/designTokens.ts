function readToken(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

export function getChartTheme() {
  const purple = readToken('--brand-purple', '#271033');
  const purpleMid = readToken('--brand-purple-mid', '#5A3B6E');
  const teal = readToken('--brand-teal', '#13B8A6');
  const tealMid = readToken('--brand-teal-mid', '#1A9E90');
  const gold = readToken('--brand-gold', '#E5B94F');
  const goldDeep = readToken('--brand-gold-deep', '#C99A32');
  const surface = readToken('--surface', '#FFFFFF');
  const border = readToken('--border', '#E5E7EB');
  const text = readToken('--text', '#202334');
  const textMuted = readToken('--text-muted', '#64748B');

  return {
    colors: [purple, teal, gold, purpleMid, tealMid, goldDeep],
    barColor: teal,
    gridColor: border,
    axisTick: { fontSize: 11, fill: textMuted },
    tooltipStyle: {
      background: surface,
      border: `1px solid ${border}`,
      borderRadius: 10,
      boxShadow: '0 8px 24px rgba(39, 16, 51, 0.12)',
      fontSize: 12,
      color: text,
    },
    labelStyle: { color: purple, fontWeight: 700, marginBottom: 4 },
    legendStyle: { fontSize: 11, color: textMuted },
    cursorStyle: { fill: 'rgba(19, 184, 166, 0.07)' },
  };
}
