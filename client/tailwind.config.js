import forms from '@tailwindcss/forms';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: '#0F295C',
        'on-navy': '#FFFFFF',
        royal: '#1D4ED8',
        'on-royal': '#FFFFFF',
        'status-green': '#15803D',
        'on-status-green': '#FFFFFF',
        'status-green-container': '#DCFCE7',
        'on-status-green-container': '#14532D',
        'status-orange': '#C2410C',
        'on-status-orange': '#FFFFFF',
        'status-orange-container': '#FFEDD5',
        'on-status-orange-container': '#7C2D12',
        'status-red': '#BA1A1A',
        'on-status-red': '#FFFFFF',
        'status-red-container': '#FEE2E2',
        'on-status-red-container': '#7F1D1D',
        'status-blue': '#1D4ED8',
        'on-status-blue': '#FFFFFF',
        'status-blue-container': '#DBEAFE',
        'on-status-blue-container': '#1E3A8A',
        'status-purple': '#6D28D9',
        'on-status-purple': '#FFFFFF',
        'status-purple-container': '#EDE9FE',
        'on-status-purple-container': '#4C1D95',
        'status-teal': '#0F766E',
        'on-status-teal': '#FFFFFF',
        'status-teal-container': '#CCFBF1',
        'on-status-teal-container': '#134E4A',
        'light-primary': '#0037B0',
        'light-on-primary': '#FFFFFF',
        'light-primary-container': '#1D4ED8',
        'light-on-primary-container': '#FFFFFF',
        'light-secondary': '#0F295C',
        'light-on-secondary': '#FFFFFF',
        'light-secondary-container': '#DCE9FF',
        'light-on-secondary-container': '#0F295C',
        'light-tertiary': '#475D93',
        'light-on-tertiary': '#FFFFFF',
        'light-tertiary-container': '#EEF0FF',
        'light-on-tertiary-container': '#152E61',
        'light-error': '#BA1A1A',
        'light-on-error': '#FFFFFF',
        'light-error-container': '#FFDAD6',
        'light-on-error-container': '#93000A',
        'light-background': '#F8F9FF',
        'light-on-background': '#0B1C30',
        'light-surface': '#F8F9FF',
        'light-surface-dim': '#E5EEFF',
        'light-surface-bright': '#FFFFFF',
        'light-surface-container-lowest': '#FFFFFF',
        'light-surface-container-low': '#EFF4FF',
        'light-surface-container': '#E5EEFF',
        'light-surface-container-high': '#DCE9FF',
        'light-surface-container-highest': '#D3E4FE',
        'light-on-surface': '#0B1C30',
        'light-surface-variant': '#E0E1F4',
        'light-on-surface-variant': '#434655',
        'light-outline': '#747686',
        'light-outline-variant': '#C4C5D7',
        'light-inverse-surface': '#213145',
        'light-inverse-on-surface': '#EAF1FF',
        'light-inverse-primary': '#B7C4FF'
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '10px',
        md: '12px',
        lg: '16px',
        xl: '20px',
        full: '9999px'
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        section: '40px',
        'page-margin': '16px'
      },
      fontFamily: {
        sans: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Manrope"', '"Inter"', 'sans-serif'],
        headline: ['"Manrope"', '"Inter"', 'sans-serif'],
        title: ['"Manrope"', '"Inter"', 'sans-serif'],
        body: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        label: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Inter"', 'system-ui', '-apple-system', 'sans-serif']
      },
      fontSize: {
        'display-lg': ['48px', { lineHeight: '56px', letterSpacing: '-0.75px', fontWeight: '700' }],
        'display-lg-mobile': ['32px', { lineHeight: '40px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'headline-lg': ['28px', { lineHeight: '36px', letterSpacing: '-0.02em', fontWeight: '700' }],
        'headline-md': ['22px', { lineHeight: '28px', letterSpacing: '-0.015em', fontWeight: '700' }],
        'title-lg': ['18px', { lineHeight: '24px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'body-lg': ['16px', { lineHeight: '24px', letterSpacing: '-0.005em', fontWeight: '400' }],
        'body-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.01em', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0.005em', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.01em', fontWeight: '600' }],
        'label-sm': ['12px', { lineHeight: '14px', letterSpacing: '0.015em', fontWeight: '600' }],
        'mono-lg': ['20px', { lineHeight: '26px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'mono-md': ['14px', { lineHeight: '20px', letterSpacing: '0px', fontWeight: '500' }]
      },
      transitionDuration: {
        'state-change': '150ms',
        'surface-enter': '220ms',
        'surface-exit': '150ms'
      },
      transitionDelay: {
        'state-change': '0ms',
        'surface-enter': '0ms',
        'surface-exit': '0ms'
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'surface-exit': 'cubic-bezier(0.3, 0, 1, 1)'
      }
    }
  },
  plugins: [forms]
};
