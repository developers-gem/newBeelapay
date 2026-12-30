import { colors, typography, spacing, elevation, gradients, motion } from '@beelapay/shared/design-tokens';

/** The web app's Tailwind theme, made from the shared design tokens. The website has its own styles.css. */
export default {
  content: ['./app/index.html', './src/**/*.{js,jsx}', '!./src/website/**'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: colors.brand,
        mint: colors.mint,
        surface: colors.surface,
        ink: colors.ink,
        success: colors.status.success,
        warning: colors.status.warning,
        danger: colors.status.danger,
        info: colors.status.info,
      },
      fontFamily: {
        sans: typography.fontFamily.sans,
        mono: typography.fontFamily.mono,
      },
      borderRadius: {
        sm: spacing.radius.sm,
        md: spacing.radius.md,
        lg: spacing.radius.lg,
        xl: spacing.radius.xl,
        pill: spacing.radius.pill,
      },
      boxShadow: {
        flat: elevation.flat,
        card: elevation.card,
        raised: elevation.raised,
        overlay: elevation.overlay,
        'wallet-card': elevation.walletCard,
      },
      backgroundImage: {
        'wallet-deep': gradients.walletDeep,
        'wallet-bright': gradients.walletBright,
        hero: gradients.hero,
      },
      transitionDuration: {
        fast: motion.duration.fast,
        DEFAULT: motion.duration.base,
        slow: motion.duration.slow,
      },
      transitionTimingFunction: {
        standard: motion.easing.standard,
        out: motion.easing.out,
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'fade-in': {
          from: { opacity: 0, transform: 'translateY(4px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
        'slide-up': {
          from: { opacity: 0, transform: 'translateY(16px)' },
          to: { opacity: 1, transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: 0, transform: 'scale(0.96)' },
          to: { opacity: 1, transform: 'scale(1)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-in': 'fade-in 200ms cubic-bezier(0,0,0.2,1) both',
        'slide-up': 'slide-up 260ms cubic-bezier(0,0,0.2,1) both',
        'scale-in': 'scale-in 180ms cubic-bezier(0,0,0.2,1) both',
      },
    },
  },
  plugins: [],
};
