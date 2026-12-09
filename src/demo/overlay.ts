import { demoEmit } from './channel';

/**
 * Demo-only chrome: the floating caption pill for the pitch video, and the helpers the recording script calls.
 *   window.__setDemoCaption(title, subtitle)   updates the pill
 *   window.__demoEmit(table, event, row)       fires a Realtime event into the app
 */
declare global {
  interface Window {
    __setDemoCaption?: (title: string, subtitle?: string) => void;
    __demoEmit?: typeof demoEmit;
  }
}

const TOP_SPACE = 78; // room for the pill: the app starts below it, and the sticky header sticks below it

const style = document.createElement('style');
style.textContent = `
  html, body { margin: 0; padding: 0; overflow-x: hidden; width: 390px; }
  #root { padding-top: ${TOP_SPACE}px; }
  header.sticky { top: ${TOP_SPACE}px !important; }
  .fixed.inset-0.z-40 { top: ${TOP_SPACE}px !important; }
  .pointer-events-none.fixed.inset-x-0.top-0 { top: ${TOP_SPACE - 4}px !important; } /* toasts sit under the caption pill, not behind it */
  #demo-caption { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 6px); left: 12px; right: 12px; margin: 0 auto; max-width: 366px;
    z-index: 9999; box-sizing: border-box; padding: 7px 14px 8px; border-radius: 16px; text-align: right; pointer-events: none;
    background: rgba(15, 23, 42, 0.92); color: #fff; border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 6px 24px rgba(15, 23, 42, 0.28); opacity: 0; transform: translateY(-8px);
    transition: opacity .35s ease, transform .35s ease; font-family: inherit; }
  #demo-caption.on { opacity: 1; transform: none; }
  #demo-caption b { display: block; font-size: 13px; line-height: 1.3; font-weight: 800; }
  #demo-caption span { display: block; margin-top: 1px; font-size: 11.5px; line-height: 1.35; color: rgba(255, 255, 255, 0.78); }
`;
document.head.appendChild(style);

const pill = document.createElement('div');
pill.id = 'demo-caption';
pill.dir = 'rtl';
pill.setAttribute('aria-live', 'polite');
document.body.appendChild(pill);

let swap: ReturnType<typeof setTimeout> | undefined;
window.__setDemoCaption = (title, subtitle = '') => {
  clearTimeout(swap);
  pill.classList.remove('on');
  swap = setTimeout(() => {
    pill.replaceChildren();
    const b = document.createElement('b');
    b.textContent = title;
    pill.appendChild(b);
    if (subtitle) {
      const s = document.createElement('span');
      s.textContent = subtitle;
      pill.appendChild(s);
    }
    pill.classList.add('on');
  }, 260);
};
window.__demoEmit = demoEmit;
