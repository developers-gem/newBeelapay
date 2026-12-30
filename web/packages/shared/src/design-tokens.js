/**
 * BeelaPay design tokens: the logo's indigo with the website's mint. The single
 * source for the web app's Tailwind theme; the phone app repeats the same values
 * in mobile/lib/core/theme/beelapay_theme.dart, so change both together.
 */

export const colors = {
  // Indigo: the logo colour. 700 is the brand itself: buttons, links, headers.
  brand: {
    950: '#1B1740',
    900: '#221A5E',
    800: '#292070',
    700: '#30257F',
    600: '#433895',
    500: '#5E51B8',
    300: '#CFC9EE',
    100: '#EEECF9',
  },
  // Mint: the accent, on indigo or behind dark text. `ink` is for money in and "done".
  mint: {
    DEFAULT: '#AEF0CF',
    100: '#DDF8EA',
    ink: '#0A6B45',
  },
  surface: {
    0: '#FFFFFF',
    50: '#F8F7FD',
    100: '#EEECF9',
    200: '#E4E1F4',
  },
  ink: {
    900: '#1B1740',
    700: '#3B3663',
    500: '#66618A',
    400: '#7F7AA3',
    300: '#D5D1EC',
    200: '#E4E1F4',
    100: '#EEECF9',
  },
  // Kept apart from the brand colours, so a status is never ambiguous
  status: {
    success: '#0A6B45',
    warning: '#9A5B00',
    danger: '#B3123A',
    info: '#30257F',
  },
};

export const typography = {
  fontFamily: {
    sans: ['"Noto Sans Variable"', 'system-ui', 'sans-serif'],
    mono: ['ui-monospace', '"SFMono-Regular"', 'Menlo', 'monospace'], // for ids
  },
  scale: {
    xs: '0.75rem',
    sm: '0.875rem',
    base: '1rem',
    lg: '1.125rem',
    xl: '1.25rem',
    '2xl': '1.5rem',
    '3xl': '1.875rem',
    '4xl': '2.25rem',
  },
};

export const spacing = {
  unit: 4, // px, base spacing unit — all spacing is a multiple of this
  radius: {
    sm: '6px',
    md: '10px',
    lg: '16px',
    xl: '24px',
    pill: '999px',
  },
};

export const elevation = {
  flat: '0 1px 2px rgba(27, 23, 64, 0.05)',
  card: '0 1px 2px rgba(27, 23, 64, 0.06), 0 8px 24px -8px rgba(27, 23, 64, 0.12)',
  raised: '0 4px 10px rgba(27, 23, 64, 0.08), 0 16px 40px -12px rgba(27, 23, 64, 0.18)',
  overlay: '0 20px 48px -12px rgba(27, 23, 64, 0.35)',
  walletCard: '0 12px 32px -8px rgba(27, 23, 64, 0.45)',
};

/** Wallet cards rotate through these, so several wallets are easy to tell apart. They never carry meaning. */
export const gradients = {
  walletDeep: 'linear-gradient(135deg, #30257F 0%, #221A5E 100%)',
  walletBright: 'linear-gradient(135deg, #5E51B8 0%, #30257F 100%)',
  hero: 'linear-gradient(160deg, #30257F 0%, #221A5E 100%)',
};

export const motion = {
  duration: {
    fast: '120ms',
    base: '200ms',
    slow: '320ms',
  },
  easing: {
    standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
  },
};

export default { colors, typography, spacing, elevation, gradients, motion };
