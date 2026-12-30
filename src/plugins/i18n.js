// https://vue-i18n.intlify.dev/

import { createI18n } from 'vue-i18n';
import {
  de as vuetifyDe,
  en as vuetifyEn,
  es as vuetifyEs,
  fr as vuetifyFr,
  uk as vuetifyUk,
} from 'vuetify/locale';
import { getLocalStorage } from '_/utils/local-storage-utils';
// TODO we should lazyload non global translations on a per page basis
// https://vue-i18n.intlify.dev/guide/advanced/lazy.html
import en from '@/translations/en.json';
import es from '@/translations/es.json';
import fr from '@/translations/fr.json';
import de from '@/translations/de.json';
import ukr from '@/translations/ukr.json';

// Vuetify reads its built-in text from the $vuetify key
const messages = {
  en: { ...en, $vuetify: vuetifyEn },
  es: { ...es, $vuetify: vuetifyEs },
  fr: { ...fr, $vuetify: vuetifyFr },
  de: { ...de, $vuetify: vuetifyDe },
  ukr: { ...ukr, $vuetify: vuetifyUk },
};

const preferredLocale = getLocalStorage('preferredLocale');
const fallbackLocale = 'en';
const locale = Object.keys(messages).includes(preferredLocale) ? preferredLocale : fallbackLocale; 

const i18n = createI18n({
  legacy: false,
  globalInjection: true,
  locale,
  // https://vue-i18n.intlify.dev/guide/essentials/fallback.html
  fallbackLocale,
  messages,
});

export default i18n;
