const expandHex = (hex: string) =>
  hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex.slice(0, 7);

/** `#rgb` / `#rrggbb` + alpha (0–1) → `#rrggbbaa`, understood by React Native and browsers. */
export const withAlpha = (hex: string, alpha: number) =>
  `${expandHex(hex)}${Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')}`;

/** Blend `hex` towards `target` by `amount` (0 = hex, 1 = target). */
export const mixColors = (hex: string, target: string, amount: number) => {
  const a = expandHex(hex);
  const b = expandHex(target);
  const channel = (i: number) =>
    Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - amount) + parseInt(b.slice(i, i + 2), 16) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(1)}${channel(3)}${channel(5)}`;
};

const luminance = (hex: string) => {
  const full = expandHex(hex);
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Whichever of `light` / `dark` reads better on `background` (WCAG contrast). */
export const getContrastText = (background: string, light = '#ffffff', dark = '#111827') =>
  contrastRatio(background, light) >= contrastRatio(background, dark) ? light : dark;
