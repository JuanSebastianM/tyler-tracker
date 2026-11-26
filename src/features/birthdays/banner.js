// Hoy: a small celebratory banner all day on an anniversary, and during the belated window after it
// in the past tense ("Tyler cumplió 2 meses el 25 de noviembre"), with "Ver celebración".
import { html } from '../../../vendor/preact.js';
import { t } from '../../lib/i18n.js';
import { recentAnniversary } from '../../lib/anniversary.js';
import { petProfile } from '../../data/stores.js';
import { Button } from '../../lib/ui/index.js';
import { bannerText, celebrationWish } from './format.js';
import { playCelebration } from './celebration.js';

/** @param {{ today: string }} props today in the settings timezone */
export function BirthdayBanner({ today }) {
  const profile = petProfile.useRow();
  const recent = profile?.birth_date ? recentAnniversary(profile.birth_date, today) : null;
  if (!recent) return null;
  const a = recent.anniversary;
  return html`<section class="birthday-banner" data-testid="birthday-banner" data-key=${a.key} aria-label=${celebrationWish(a)}>
    <span class="birthday-banner-art" aria-hidden="true">
      <span class="mini-balloon balloon-tone-1"></span>
      <span class="mini-balloon balloon-tone-0"></span>
      <span class="mini-balloon balloon-tone-2"></span>
    </span>
    <div class="birthday-banner-text">
      <p class="birthday-banner-title">${bannerText(a, profile?.name || 'Tyler', today)}</p>
      ${recent.belated ? null : html`<p class="birthday-banner-wish">${celebrationWish(a)}</p>`}
    </div>
    <${Button} variant="secondary" size="sm" icon="balloon" onClick=${() => playCelebration(a)} data-testid="banner-replay">${t('birthdays.replay')}</${Button}>
  </section>`;
}
