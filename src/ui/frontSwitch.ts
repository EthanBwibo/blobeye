import { chooseFront, currentFront, parseFront } from '../car/front';

/** Wire up the Blobeye / Hawkeye buttons on sheet 1: each press chooses its front, and the pressed one shows it. */
export function bindFrontSwitch(): void {
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-front]'));
  const show = (): void => {
    for (const button of buttons) button.setAttribute('aria-pressed', String(parseFront(button.dataset.front) === currentFront()));
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      chooseFront(parseFront(button.dataset.front));
      show();
    });
  }
  show();
}
