// The credits page: the records beside the assets, read in whole and set out in groups (see render.ts).
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '../styles.css';
import './credits.css';
import car from '../../public/car/LICENSE.txt?raw';
import xray from '../../public/xray/CREDITS.md?raw';
import env from '../../public/env/CREDITS.md?raw';
import sound from '../../public/sound/CREDITS.md?raw';
import { creditGroups, creditPanels } from './render';

document.getElementById('credits')!.innerHTML = creditPanels(creditGroups({ car, xray, env, sound }));
