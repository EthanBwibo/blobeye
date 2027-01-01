/**
 * The stage's CC BY 4.0 models, credited on the end screen: title, author, link and licence for each, as
 * `public/env/CREDITS.md` has them in full (with what was changed).
 */
interface Credit {
  title: string;
  url: string;
  author: string;
  by: string;
}

const MODELS: Record<string, Credit[]> = {
  Trees: [
    { title: 'Umbrella Thorn Savannah Acacia', url: 'https://sketchfab.com/3d-models/umbrella-thorn-savannah-acacia-6c0c434962af4be78d9d296812fc341d', author: 'KABURA KURIA', by: 'https://sketchfab.com/KABURAKURIA' },
    { title: 'Whistling Thorn Savannah Acacia', url: 'https://sketchfab.com/3d-models/whistling-thorn-savannah-acacia-9e905e9c153845c5a72e55f720d44846', author: 'KABURA KURIA', by: 'https://sketchfab.com/KABURAKURIA' },
    { title: 'Acacia tree', url: 'https://sketchfab.com/3d-models/acacia-tree-bb14c2bb679b4d0bb1c578a27e2ddabf', author: 'evolveduk', by: 'https://sketchfab.com/evolveduk' },
  ],
  Animals: [
    { title: 'Zebra', url: 'https://sketchfab.com/3d-models/zebra-2306328d44b942efb16516cd6083e245', author: 'victorberdugo1', by: 'https://sketchfab.com/victorberdugo1' },
    { title: 'Reticulated Giraffe - Rigged & Animated', url: 'https://sketchfab.com/3d-models/reticulated-giraffe-rigged-animated-b8a7cf34d2614b8c93e76d5300f9aaaa', author: 'Animal Animator', by: 'https://sketchfab.com/animalanimator' },
    { title: 'Ostrich Walk Animation', url: 'https://sketchfab.com/3d-models/ostrich-walk-animation-e504395c06d541be8ac64037170a4de5', author: 'Nailie', by: 'https://sketchfab.com/t9831_kd42' },
    { title: 'Gazella', url: 'https://sketchfab.com/3d-models/gazella-b2c70a0821ef4c6ca0c096e33bc97593', author: 'kenchoo', by: 'https://sketchfab.com/kenchoo' },
    { title: 'Wildebeest', url: 'https://sketchfab.com/3d-models/wildebeest-f01175538f7b4ffe8e2648d772e94c5c', author: 'hendrikReyneke', by: 'https://sketchfab.com/hendrikReyneke' },
    { title: 'Zebu Cattle Bull animal 3d model free', url: 'https://sketchfab.com/3d-models/zebu-cattle-bull-animal-3d-model-free-42130d7b6a0f4d54ab4ca6027122da7a', author: 'iRahulRajput', by: 'https://sketchfab.com/rt699448' },
  ],
  'Race furniture': [
    { title: 'Finish Line', url: 'https://sketchfab.com/3d-models/finish-line-70aecb6bac234266bdebd22322396caa', author: 'Kemal Çolak', by: 'https://sketchfab.com/kemalcolak' },
    { title: 'Metal Barrier | Game Ready | 4K', url: 'https://sketchfab.com/3d-models/metal-barrier-game-ready-4k-3843be0d065847bc8e0b2b2002e7e46f', author: 'bralunit', by: 'https://sketchfab.com/bral_unit' },
    { title: 'Traffic Cones', url: 'https://sketchfab.com/3d-models/traffic-cones-e03b1d2dfdc0416bb8324d15573ea60c', author: 'NotAnotherApocalypticCo.', by: 'https://sketchfab.com/notanotherapocalypticco' },
  ],
};

const link = (href: string, text: string): string => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const escape = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** The credit lines, as HTML: one for each group, every model in it with its author, under CC BY 4.0. */
export const MODEL_CREDITS = Object.entries(MODELS)
  .map(([group, credits]) => `${group}: ${credits.map((c) => `${link(c.url, `"${escape(c.title)}"`)} by ${link(c.by, escape(c.author))}`).join(', ')}${group === 'Animals' ? ` (the gazelle with ${link('https://sketchfab.com/hendrikReyneke', 'hendrikReyneke')})` : ''}, ${link('http://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}`)
  .join('<br>');
