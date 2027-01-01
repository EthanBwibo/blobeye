/**
 * The strip of pace notes at the top of the screen: the next call large, the ones after it smaller beside
 * it, with "into", "and" or a distance between them. The page is only touched when what is shown changes:
 * cards that stay are moved, not drawn again, and glide to their new place (the strip's one layout read is
 * then); a new card slides in and one passed fades out. With reduced motion they just change.
 */
import type { Note, Shown } from './notes';
import { callHtml, linkHtml } from './paceIcons';

const GLIDE: KeyframeAnimationOptions = { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' };
const LEAVE: KeyframeAnimationOptions = { duration: 220, easing: 'ease-in' };

/** What the strip shows, as one string a frame can be compared by. */
export const stripKey = (shown: readonly Shown[]): string => shown.map((s) => `${s.index}${s.link === null ? '' : `>${s.link}`}`).join(' ');

/** The strip's parts in order: each call's card, and the link after it. Each has a key that stays with it while it is up. */
export function stripParts(notes: readonly Pick<Note, 'sign'>[], shown: readonly Shown[]): { key: string; html: string }[] {
  return shown.flatMap(({ index, link }) => {
    const card = { key: `c${index}`, html: callHtml(notes[index]!) };
    return link === null ? [card] : [card, { key: `l${index}:${link}`, html: linkHtml(link) }];
  });
}

export interface PaceStrip {
  show(shown: readonly Shown[]): void;
  /** A new stage's notes: the strip empties. */
  reset(notes: readonly Note[]): void;
}

export function createPaceStrip(el: HTMLElement, first: readonly Note[]): PaceStrip {
  let notes = first;
  let shownKey = '';
  let parts = new Map<string, HTMLElement>();
  const make = (html: string): HTMLElement => {
    const t = document.createElement('template');
    t.innerHTML = html;
    return t.content.firstElementChild as HTMLElement;
  };
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const show = (shown: readonly Shown[]): void => {
    const key = stripKey(shown);
    if (key === shownKey) return;
    shownKey = key;
    const moving = !still();
    const before = new Map<string, DOMRect>();
    if (moving) for (const [k, part] of parts) before.set(k, part.getBoundingClientRect());

    const next = new Map<string, HTMLElement>();
    const fresh = new Set<HTMLElement>();
    stripParts(notes, shown).forEach(({ key: k, html }, i) => {
      let part = parts.get(k);
      if (!part) fresh.add((part = make(html)));
      part.classList.toggle('lead', i === 0);
      next.set(k, part);
    });
    // A call the screen had no room for (rally.css) goes at once: it has nowhere to fade from.
    const drawn = ([k]: [string, HTMLElement]) => moving && before.get(k)!.width > 0;
    const leaving = [...parts].filter(([k]) => !next.has(k));
    for (const part of leaving.filter((entry) => !drawn(entry))) part[1].remove();
    parts = next;
    el.append(...next.values());
    if (!moving) return;
    // Passed calls leave the flow where they were, so the rest can move up, and fade from there.
    const fading = leaving.filter(drawn);
    for (const [, part] of fading) part.classList.add('gone');
    const box = el.getBoundingClientRect();
    for (const [k, part] of fading) {
      const was = before.get(k)!;
      part.style.left = `${was.left - box.left}px`;
      part.style.top = `${was.top - box.top}px`;
      el.append(part);
      part.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-32px) scale(.9)' }], LEAVE).onfinish = () => part.remove();
    }
    for (const [k, part] of next) {
      if (fresh.has(part)) {
        part.animate([{ opacity: 0, transform: 'translateX(40px)' }, { opacity: 1, transform: 'none' }], GLIDE);
        continue;
      }
      const was = before.get(k)!;
      const now = part.getBoundingClientRect();
      if (!was.width || !now.width) continue;
      const scale = was.height / now.height;
      if (Math.abs(was.left - now.left) < 0.5 && Math.abs(scale - 1) < 0.01) continue;
      part.animate([{ transform: `translate(${was.left - now.left}px,${was.top - now.top}px) scale(${scale})` }, { transform: 'none' }], GLIDE);
    }
  };

  return {
    show,
    reset(given) {
      notes = given;
      shownKey = '';
      parts = new Map();
      el.replaceChildren();
    },
  };
}
