const HEX_COLOR = /^#([0-9a-f]{6})$/i;

export const THEME_PRESET_COLORS: Record<string, { primary: string; secondary: string }> = {
  'cyber-padel': { primary: '#10b981', secondary: '#00e5ff' },
  'sunset-clay': { primary: '#ea580c', secondary: '#f59e0b' },
  'ocean-frost': { primary: '#0284c7', secondary: '#06b6d4' },
  dark: { primary: '#10b981', secondary: '#0ea5e9' },
  light: { primary: '#10b981', secondary: '#0ea5e9' },
};

export function normalizeHexColor(value: string | null | undefined, fallback: string) {
  return value && HEX_COLOR.test(value.trim()) ? value.trim().toLowerCase() : fallback;
}

export function getReadableForeground(background: string) {
  const match = HEX_COLOR.exec(background);
  if (!match) return '#ffffff';
  const rgb = [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16) / 255);
  const linear = rgb.map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  // Punto de cruce WCAG entre blanco y slate-900. Por encima de este valor
  // el texto oscuro ofrece mayor relación de contraste.
  return luminance > 0.179 ? '#0f172a' : '#ffffff';
}

export function getThemeColors(
  theme: string | null | undefined,
  customPrimary?: string | null,
  customSecondary?: string | null
) {
  const normTheme = theme && THEME_PRESET_COLORS[theme] ? theme : 'light';
  const defaults = THEME_PRESET_COLORS[normTheme] || THEME_PRESET_COLORS.light;
  const primary = normalizeHexColor(customPrimary, defaults.primary);
  const secondary = normalizeHexColor(customSecondary, defaults.secondary);

  if (normTheme === 'cyber-padel') {
    return {
      themeName: 'cyber-padel',
      themeClass: 'dark theme-cyber-padel',
      primary,
      secondary,
      isDark: true,
    };
  }
  if (normTheme === 'sunset-clay') {
    return {
      themeName: 'sunset-clay',
      themeClass: 'dark theme-sunset-clay',
      primary,
      secondary,
      isDark: true,
    };
  }
  if (normTheme === 'ocean-frost') {
    return {
      themeName: 'ocean-frost',
      themeClass: 'dark theme-ocean-frost',
      primary,
      secondary,
      isDark: true,
    };
  }
  if (normTheme === 'dark') {
    return {
      themeName: 'dark',
      themeClass: 'dark',
      primary,
      secondary,
      isDark: true,
    };
  }
  return {
    themeName: 'light',
    themeClass: '',
    primary,
    secondary,
    isDark: false,
  };
}

export function buildThemeCssVars(
  theme: string | null | undefined,
  customPrimary?: string | null,
  customSecondary?: string | null
): Record<string, string> {
  const colors = getThemeColors(theme, customPrimary, customSecondary);
  const primaryFg = getReadableForeground(colors.primary);
  const secondaryFg = getReadableForeground(colors.secondary);

  return {
    '--color-primary': colors.primary,
    '--color-primary-foreground': primaryFg,
    '--primary': colors.primary,
    '--primary-foreground': primaryFg,
    '--ring': colors.primary,
    '--color-secondary': colors.secondary,
    '--color-secondary-foreground': secondaryFg,
  };
}
