// Component imports are handled by autoImport: true in vite.config.mjs
import { createVuetify } from 'vuetify';
import { aliases, mdi } from 'vuetify/iconsets/mdi';
import { createVueI18nAdapter } from 'vuetify/locale/adapters/vue-i18n';
import { useI18n } from 'vue-i18n';
import i18n from '@/plugins/i18n';

import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';

const cuttleTheme = {
  dark: false,
  colors: {
    // Standard UI colors
    primary: '#E1306C',
    secondary: '#FD6222',
    accent: '#219653',
    'accent-lighten1': '#43b16c',
    disabled: '#ACACAC',
    anchor: '#4dd0e1',

    // Muted UI colors
    neutral: '#A3ADB5',
    'neutral-lighten2': '#E6E9EB',
    'neutral-darken2': '#607280',

    // Game mode colors
    casual: '#5865F2',

    // Surface colors
    'base-dark': '#4A2416',
    'base-light': '#FFF4D7',

    // Game state colors
    frozen: '#00a5ff',
    forfeit: '#FAAB34',

    // Ranking colors
    firstPlace: '#AF9500',
    secondPlace: '#636361',
    thirdPlace: '#6A3805',

    // Text colors
    'text-light': '#FFFFFF',
    'text-dark': '#111111',

    // UI element colors
    shadow: '#000000',
    'history-panel': '#F1C8A0',
    'quote-bg': '#425CE6',
    'quote-text': '#FCFDFC',

    // Table colors (use with opacity)
    'table-row': '#30201B',
    'table-row-active': '#901D44',

    // Link colors
    'stats-link': '#006064',
  },
};

export default createVuetify({
  locale: {
    adapter: createVueI18nAdapter({ i18n, useI18n }),
  },
  icons: {
    defaultSet: 'mdi',
    aliases,
    sets: {
      mdi,
    },
  },
  theme: {
    defaultTheme: 'cuttleTheme',
    themes: {
      cuttleTheme,
    },
  },
});
