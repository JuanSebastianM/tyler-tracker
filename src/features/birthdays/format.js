// Words for anniversaries in the app language (thin wrappers over t() and Intl).
import { t, getLocale } from '../../lib/i18n.js';
import { INTL_LOCALE } from '../../config.js';

/** @typedef {import('../../lib/anniversary.js').Anniversary} Anniversary */
/** @typedef {import('../../lib/i18n.js').Locale} Locale */

/** "3 meses" / "1 año" / "2 years". @param {Anniversary} a @param {Locale} [locale] */
export function anniversaryLabel(a, locale = getLocale()) {
  return t(`birthdays.label.${a.unit}`, { count: a.count }, locale);
}

/** "Cumplemés" / "Cumpleaños". @param {Anniversary} a */
export const anniversaryKind = (a) => t(`birthdays.kind.${a.unit}`);

/** "25 de noviembre" / "November 25" (no year: these are always recent or listed under their month). @param {string} date */
export function dayMonth(date) {
  const [y, m, d] = date.split('-').map(Number);
  const locale = getLocale();
  return new Intl.DateTimeFormat(INTL_LOCALE[locale] || locale, { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * The celebration's message: "¡Tyler cumple 3 meses!" on the day, "¡Tyler cumplió 2 meses el 25 de
 * noviembre!" afterwards. @param {Anniversary} a @param {string} name @param {string} today
 */
export function celebrationMessage(a, name, today) {
  const past = a.date < today;
  return t(`birthdays.celebrate.${a.unit}${past ? 'Past' : ''}`, { count: a.count, name, date: dayMonth(a.date) });
}

/** "¡Feliz cumplemés!" / "¡Feliz cumpleaños!". @param {Anniversary} a */
export const celebrationWish = (a) => t(a.unit === 'year' ? 'birthdays.celebrate.wishYear' : 'birthdays.celebrate.wishMonth');

/** The Hoy banner: "¡Hoy Tyler cumple 3 meses!" or "Tyler cumplió 2 meses el 25 de noviembre". @param {Anniversary} a @param {string} name @param {string} today */
export function bannerText(a, name, today) {
  const past = a.date < today;
  return t(`birthdays.banner.${a.unit}${past ? 'Past' : ''}`, { count: a.count, name, date: dayMonth(a.date) });
}
