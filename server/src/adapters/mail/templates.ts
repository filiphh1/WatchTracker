// E-mail texts. Every value that came from a user is HTML-escaped before it goes into the HTML part.
import type { UpcomingResponse } from '@watchtracker/shared';
import type { MailMessage } from './mailer.js';

export function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

function layout(title: string, paragraphs: string[], button?: { label: string; url: string }): string {
  const btn = button
    ? `<p><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:10px 18px;background:#4f8cff;color:#fff;border-radius:8px;text-decoration:none">${escapeHtml(button.label)}</a></p>
       <p style="color:#666;font-size:13px">Or open this link: ${escapeHtml(button.url)}</p>`
    : '';
  return `<!doctype html><html><body style="font-family:system-ui,sans-serif;max-width:520px;margin:auto;color:#222">
<h2>${escapeHtml(title)}</h2>
${paragraphs.map((p) => `<p>${p}</p>`).join('\n')}
${btn}
<p style="color:#999;font-size:12px">WatchTracker</p></body></html>`;
}

export function verificationEmail(to: string, username: string, url: string): MailMessage {
  return {
    to,
    subject: 'Confirm your WatchTracker e-mail address',
    text: `Hi ${username},\n\nConfirm your e-mail address to start using WatchTracker:\n${url}\n\nThe link is valid for 48 hours. If you did not create this account, ignore this e-mail.\n`,
    html: layout(
      'Confirm your e-mail address',
      [
        `Hi ${escapeHtml(username)},`,
        'Confirm your e-mail address to start using WatchTracker. The link is valid for 48 hours.',
        'If you did not create this account, ignore this e-mail.',
      ],
      { label: 'Confirm e-mail', url },
    ),
  };
}

export function passwordResetEmail(to: string, username: string, url: string): MailMessage {
  return {
    to,
    subject: 'Reset your WatchTracker password',
    text: `Hi ${username},\n\nSomeone (hopefully you) asked to reset your WatchTracker password. Choose a new one here:\n${url}\n\nThe link is valid for 1 hour and works once. If you did not ask for this, ignore this e-mail; your password stays the same.\n`,
    html: layout(
      'Reset your password',
      [
        `Hi ${escapeHtml(username)},`,
        'Someone (hopefully you) asked to reset your WatchTracker password. The link is valid for 1 hour and works once.',
        'If you did not ask for this, ignore this e-mail; your password stays the same.',
      ],
      { label: 'Choose a new password', url },
    ),
  };
}

export function emailChangedNotice(to: string, username: string, newEmail: string): MailMessage {
  return {
    to,
    subject: 'Your WatchTracker e-mail address was changed',
    text: `Hi ${username},\n\nThe e-mail address of your WatchTracker account was changed to ${newEmail}.\nIf this was not you, reset your password immediately.\n`,
    html: layout('Your e-mail address was changed', [
      `Hi ${escapeHtml(username)},`,
      `The e-mail address of your WatchTracker account was changed to <b>${escapeHtml(newEmail)}</b>.`,
      'If this was not you, reset your password immediately.',
    ]),
  };
}

const when = (days: number) => (days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`);

/** The weekly "coming up" e-mail. Titles come from TMDB but are escaped like any other outside text. */
export function weeklyDigestEmail(
  to: string,
  username: string,
  coming: UpcomingResponse,
  appUrl: string,
): MailMessage {
  const episodes = coming.shows.map(
    (s) =>
      `${s.item.title} — S${s.episode.seasonNumber}E${s.episode.episodeNumber} ${s.episode.name} (${s.episode.airDate}, ${when(s.daysUntil)})`,
  );
  const releases = coming.movies.map((m) => `${m.item.title} (${m.releaseDate}, ${when(m.daysUntil)})`);
  const list = (title: string, lines: string[]) =>
    lines.length ? `<b>${title}</b><br>${lines.map((l) => `• ${escapeHtml(l)}`).join('<br>')}` : '';
  const textList = (title: string, lines: string[]) =>
    lines.length ? `${title}\n${lines.map((l) => `  - ${l}`).join('\n')}\n\n` : '';

  return {
    to,
    subject: 'Coming up this week on WatchTracker',
    text:
      `Hi ${username},\n\nHere is what is coming up in the next 7 days:\n\n` +
      textList('New episodes', episodes) +
      textList('Movie releases', releases) +
      `Open WatchTracker: ${appUrl}\nYou get this e-mail because the weekly digest is on (Profile → Notifications).\n`,
    html: layout(
      'Coming up this week',
      [
        `Hi ${escapeHtml(username)}, here is what is coming up in the next 7 days:`,
        list('New episodes', episodes),
        list('Movie releases', releases),
        'You get this e-mail because the weekly digest is on (Profile → Notifications).',
      ].filter(Boolean),
      { label: 'Open WatchTracker', url: appUrl },
    ),
  };
}
