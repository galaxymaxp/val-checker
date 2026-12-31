/**
 * The website's monochrome palette (app/globals.css): near-black ground,
 * translucent white surfaces, and tier colour used only as a hairline accent.
 * The app runs in dark mode so native controls match the website.
 */
export const palette = {
  background: '#08090b',
  card: 'rgba(255,255,255,0.045)',
  inset: 'rgba(255,255,255,0.022)',
  line: 'rgba(255,255,255,0.18)',
  text: '#f4f5f7',
  textMuted: 'rgba(255,255,255,0.60)',
  tint: '#ffffff',
} as const;

export const radius = { large: 22, medium: 14, small: 10 } as const;
