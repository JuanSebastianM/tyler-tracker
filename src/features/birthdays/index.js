// Feature: birthdays (month-birthdays and birthdays). No tab and no routes of its own: the shell
// mounts the celebration (Celebrations), Hoy shows the banner (BirthdayBanner) and Recuerdos lists
// the anniversaries. The rule is src/lib/anniversary.js; notifications are in the push function.

/** @type {import('../registry.js').Feature} */
export const feature = {
  id: 'birthdays',
  routes: [],
};
