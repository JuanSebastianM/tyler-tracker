// #/profile/memories: milestones and photos, newest first, grouped by month, with Tyler's age at
// each one, plus every month-birthday / birthday reached so far (computed; "Ver celebración" replays
// it). Editors add milestones (with photos) and loose photos, edit and delete them, and add a note
// or photos to an anniversary.
import { html, useState } from '../../../vendor/preact.js';
import { t, formatDate } from '../../lib/i18n.js';
import { EditorOnly, useIsEditor } from '../../lib/auth.js';
import { href } from '../../lib/router.js';
import { Card, Button, IconButton, Fab, Sheet, List, ListRow, EmptyState, Skeleton, Badge, Icon, PhotoViewer, PendingMark } from '../../lib/ui/index.js';
import { milestones, photos, petProfile, useTimezone } from '../../data/stores.js';
import { photoUrl } from '../../data/photos.js';
import { DEFAULT_BIRTH_DATE } from '../../config.js';
import { getToday } from '../../data/derived.js';
import { anniversariesThrough } from '../../lib/anniversary.js';
import { anniversaryLabel, anniversaryKind } from '../birthdays/format.js';
import { playCelebration } from '../birthdays/celebration.js';
import { buildTimeline, groupByMonth, timelinePhotos, photoDate, unusedSuggestions } from './logic.js';
import { ageLabel, monthLabel, suggestions } from './format.js';
import { MilestoneSheet, AddPhotosSheet, EditPhotoSheet } from './memory-forms.js';

/** @typedef {import('../../data/types').Photo} Photo */
/** @typedef {import('../../data/types').Milestone} Milestone */
/** @typedef {import('./logic.js').TimelineItem} TimelineItem */

/**
 * @typedef {{ kind: 'none' } | { kind: 'choose' } | { kind: 'addMilestone', title?: string } |
 *   { kind: 'editMilestone', milestone: Milestone, photos: Photo[] } | { kind: 'addPhotos' } |
 *   { kind: 'anniversary', anniversary: import('../../lib/anniversary.js').Anniversary, milestone: Milestone | null, photos: Photo[] } |
 *   { kind: 'editPhoto', photo: Photo }} Panel
 */

export function MemoriesScreen() {
  const tz = useTimezone();
  const ms = milestones.useRows();
  const ps = photos.useRows();
  const mState = milestones.useState();
  const pState = photos.useState();
  const profile = petProfile.useRow();
  const isEditor = useIsEditor();
  const birth = profile?.birth_date || DEFAULT_BIRTH_DATE;
  const [panel, setPanel] = useState(/** @type {Panel} */ ({ kind: 'none' }));
  const [viewer, setViewer] = useState(/** @type {{ index: number, opener: HTMLElement | null } | null} */ (null));

  // Anniversaries only from the real birth date (cached or loaded), never the default.
  const anniversaries = profile?.birth_date ? anniversariesThrough(profile.birth_date, getToday(tz).date) : [];
  const items = buildTimeline(ms, ps, tz, anniversaries);
  const months = groupByMonth(items);
  const allPhotos = timelinePhotos(items);
  const viewerPhotos = allPhotos.map((p) => ({ id: p.id, url: photoUrl(p.storage_path), caption: p.caption || '', date: photoDate(p, tz) }));
  // The automatic anniversaries are not "memories" the parents saved: with nothing stored yet the
  // empty state (and its quick picks) still shows, above them.
  const nothingStored = !ms.length && !ps.length;
  const loading = nothingStored && (mState.status === 'idle' || mState.status === 'loading') && (pState.status === 'idle' || pState.status === 'loading');
  const close = () => setPanel({ kind: 'none' });

  /** @param {Photo} p @param {any} e */
  const openPhoto = (p, e) => setViewer({ index: allPhotos.findIndex((x) => x.id === p.id), opener: e.currentTarget });

  return html`<div class="profile memories stack">
    ${loading
      ? html`<${Card}><${Skeleton} lines=${4} /></${Card}>`
      : html`${nothingStored
            ? html`<${Card}>
                <${EmptyState}
                  icon="camera"
                  title=${t('profile.memories.emptyTitle')}
                  body=${isEditor ? t('profile.memories.emptyBodyEditor') : t('profile.memories.emptyBody')}
                />
                <${EditorOnly}><${QuickPicks} milestones=${ms} onPick=${(/** @type {string} */ title) => setPanel({ kind: 'addMilestone', title })} /></${EditorOnly}>
              </${Card}>`
            : null}
          ${months.map(
            (g) => html`<section class="memories-month" key=${g.month} aria-labelledby=${`month-${g.month}`}>
              <h2 class="memories-month-title" id=${`month-${g.month}`}>${monthLabel(g.month)}</h2>
              <ol class="timeline">
                ${g.items.map(
                  (item) => html`<li class="timeline-item" key=${item.key}>
                    <${TimelineEntry}
                      item=${item}
                      birth=${birth}
                      onPhoto=${openPhoto}
                      onEdit=${!isEditor
                        ? null
                        : item.kind === 'milestone'
                          ? () => setPanel({ kind: 'editMilestone', milestone: item.milestone, photos: item.photos })
                          : item.kind === 'anniversary'
                            ? () => setPanel({ kind: 'anniversary', anniversary: item.anniversary, milestone: item.milestone, photos: item.photos })
                            : null}
                    />
                  </li>`,
                )}
              </ol>
            </section>`,
          )}`}
    <${EditorOnly}>
      <${Fab} label=${t('profile.memories.add')} onClick=${() => setPanel({ kind: 'choose' })} data-testid="fab-add" />
    </${EditorOnly}>

    ${panel.kind === 'choose'
      ? html`<${Sheet} open=${true} onClose=${close} title=${t('profile.memories.add')}>
          <${List}>
            <${ListRow} icon="star" iconTone="gold" title=${t('profile.memories.addMilestone')} subtitle=${t('profile.memories.addMilestoneBody')} onClick=${() => setPanel({ kind: 'addMilestone' })} data-testid="choose-milestone" />
            <${ListRow} icon="image" iconTone="blue" title=${t('profile.memories.addPhotos')} subtitle=${t('profile.memories.addPhotosBody')} onClick=${() => setPanel({ kind: 'addPhotos' })} data-testid="choose-photos" />
          </${List}>
        </${Sheet}>`
      : null}
    ${panel.kind === 'addMilestone' ? html`<${MilestoneSheet} milestone=${null} initialTitle=${panel.title || ''} onClose=${close} />` : null}
    ${panel.kind === 'editMilestone' ? html`<${MilestoneSheet} milestone=${panel.milestone} existingPhotos=${panel.photos} onClose=${close} />` : null}
    ${panel.kind === 'anniversary'
      ? html`<${MilestoneSheet} milestone=${panel.milestone} existingPhotos=${panel.photos} anniversary=${panel.anniversary} onClose=${close} />`
      : null}
    ${panel.kind === 'addPhotos' ? html`<${AddPhotosSheet} onClose=${close} />` : null}
    ${panel.kind === 'editPhoto' ? html`<${EditPhotoSheet} photo=${panel.photo} onClose=${close} />` : null}

    ${viewer && viewerPhotos.length
      ? html`<${PhotoViewer}
          photos=${viewerPhotos}
          index=${viewer.index}
          opener=${viewer.opener}
          onIndex=${(/** @type {number} */ index) => setViewer((v) => (v ? { ...v, index } : v))}
          onClose=${() => setViewer(null)}
          actions=${isEditor
            ? (/** @type {{ id: string }} */ vp) => {
                const p = allPhotos.find((x) => x.id === vp.id);
                return p
                  ? html`<${Button} variant="secondary" size="sm" icon="edit" onClick=${() => setPanel({ kind: 'editPhoto', photo: p })} data-testid="viewer-edit">${t('profile.memories.editPhoto')}</${Button}>`
                  : null;
              }
            : undefined}
        />`
      : null}
  </div>`;
}

/**
 * @param {{ item: TimelineItem, birth: string, onPhoto: (p: Photo, e: any) => void, onEdit: (() => void) | null }} props
 */
function TimelineEntry({ item, birth, onPhoto, onEdit }) {
  const age = ageLabel(birth, item.date);
  const head = html`<div class="entry-meta">
    <time datetime=${item.date}>${formatDate(item.date, 'long')}</time>
    ${item.kind === 'anniversary' ? html`<${Badge} tone="gold" icon="balloon">${anniversaryKind(item.anniversary)}</${Badge}>` : age ? html`<${Badge} tone="gold">${age}</${Badge}>` : null}
  </div>`;
  if (item.kind === 'anniversary') {
    const m = item.milestone;
    const title = anniversaryLabel(item.anniversary);
    return html`<article class=${`card entry entry-anniversary${m?._pending ? ' is-pending' : ''}`} data-testid="anniversary-entry" data-key=${item.anniversary.key}>
      <span class="entry-dot entry-dot-anniversary" aria-hidden="true"><${Icon} name="balloon" size=${15} strokeWidth=${2.2} /></span>
      <div class="entry-head">
        <div>${head}<h3 class="entry-title">${title}${m?._pending ? html` <${PendingMark} row=${m} />` : null}</h3></div>
        ${onEdit && m ? html`<${IconButton} icon="edit" label=${t('birthdays.memories.editNamed', { title })} onClick=${onEdit} data-testid="edit-anniversary" />` : null}
      </div>
      ${m?.story ? html`<p class="entry-story pre-line">${m.story}</p>` : null}
      <${PhotoGrid} photos=${item.photos} onPhoto=${onPhoto} />
      <div class="button-row entry-actions">
        <${Button} variant="secondary" size="sm" icon="balloon" aria-label=${t('birthdays.replayNamed', { title })} onClick=${() => playCelebration(item.anniversary)} data-testid="replay-celebration">${t('birthdays.replay')}</${Button}>
        ${onEdit && !m
          ? html`<${Button} variant="ghost" size="sm" icon="camera" aria-label=${t('birthdays.memories.addNamed', { title })} onClick=${onEdit} data-testid="add-to-anniversary">${t('birthdays.memories.add')}</${Button}>`
          : null}
      </div>
    </article>`;
  }
  if (item.kind === 'milestone') {
    const m = item.milestone;
    return html`<article class=${`card entry entry-milestone${m._pending ? ' is-pending' : ''}`} data-testid="milestone-entry">
      <span class="entry-dot" aria-hidden="true"><${Icon} name="star" size=${14} strokeWidth=${2.4} /></span>
      <div class="entry-head">
        <div>${head}<h3 class="entry-title">${m.title}${m._pending ? html` <${PendingMark} row=${m} />` : null}</h3></div>
        ${onEdit ? html`<${IconButton} icon="edit" label=${t('profile.memories.editNamed', { title: m.title })} onClick=${onEdit} data-testid="edit-milestone" />` : null}
      </div>
      ${m.story ? html`<p class="entry-story pre-line">${m.story}</p>` : null}
      <${PhotoGrid} photos=${item.photos} onPhoto=${onPhoto} />
    </article>`;
  }
  const single = item.photos.length === 1 ? item.photos[0] : null;
  return html`<article class="card entry entry-photos" data-testid="photos-entry">
    <span class="entry-dot entry-dot-photo" aria-hidden="true"><${Icon} name="image" size=${14} strokeWidth=${2.4} /></span>
    ${head}
    <h3 class="entry-title entry-title-sm">${single?.caption || t('profile.memories.photoCount', { count: item.photos.length })}</h3>
    <${PhotoGrid} photos=${item.photos} onPhoto=${onPhoto} />
  </article>`;
}

/** @param {{ photos: Photo[], onPhoto: (p: Photo, e: any) => void }} props */
function PhotoGrid({ photos: list, onPhoto }) {
  if (!list.length) return null;
  return html`<ul class=${`photo-grid photo-grid-${Math.min(list.length, 3)}`}>
    ${list.map(
      (p) => html`<li key=${p.id}>
        <button type="button" class=${`photo-thumb${p._pending ? ' is-pending' : ''}`} onClick=${(/** @type {any} */ e) => onPhoto(p, e)} aria-label=${p.caption ? t('profile.memories.openPhotoNamed', { caption: p.caption }) : t('profile.memories.openPhoto')} data-testid="photo-thumb">
          <img src=${photoUrl(p.storage_path)} alt="" loading="lazy" decoding="async" width=${p.width || undefined} height=${p.height || undefined} />
        </button>
      </li>`,
    )}
  </ul>`;
}

/** Suggested first milestones as quick picks. @param {{ milestones: Milestone[], onPick: (title: string) => void }} props */
function QuickPicks({ milestones: ms, onPick }) {
  const picks = unusedSuggestions(suggestions(), ms).slice(0, 6);
  if (!picks.length) return null;
  return html`<div class="quick-picks-block">
    <p class="field-label">${t('profile.memories.quickPicks')}</p>
    <div class="chips" data-testid="quick-picks">
      ${picks.map((s) => html`<button type="button" class="chip" onClick=${() => onPick(s.title)}>${s.title}</button>`)}
    </div>
  </div>`;
}

/** Teaser on the main profile screen: latest photos + link to the timeline. */
export function MemoriesCard() {
  const tz = useTimezone();
  const ms = milestones.useRows();
  const ps = photos.useRows();
  const items = buildTimeline(ms, ps, tz);
  const latest = timelinePhotos(items).slice(0, 4);
  const lastMilestone = ms[0];
  return html`<${Card}
    title=${t('profile.memories.title')}
    action=${html`<${Button} variant="ghost" size="sm" href=${href('/profile/memories')} data-testid="open-memories">${t('profile.memories.seeAll')}</${Button}>`}
    data-testid="memories-card"
  >
    ${latest.length
      ? html`<a class="teaser-strip" href=${href('/profile/memories')} aria-label=${t('profile.memories.seeAll')}>
          ${latest.map((p) => html`<img key=${p.id} src=${photoUrl(p.storage_path)} alt="" loading="lazy" decoding="async" />`)}
        </a>`
      : null}
    <p class="muted profile-note">
      ${ms.length || ps.length
        ? t('profile.memories.summary', { milestones: t('profile.memories.milestoneCount', { count: ms.length }), photos: t('profile.memories.photoCount', { count: ps.length }) })
        : t('profile.memories.teaserEmpty')}
    </p>
    ${lastMilestone ? html`<p class="teaser-last"><${Icon} name="star" size=${16} /><span>${t('profile.memories.latest', { title: lastMilestone.title, date: formatDate(lastMilestone.happened_on, 'medium') })}</span></p>` : null}
  </${Card}>`;
}
