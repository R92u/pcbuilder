// Each wave unfolds into one half of the glass rim.
const waves = [
  [
    'M49 42 C56 42 57 37 66 40 S84 47 97 41 S119 36 130 40 S146 46 151 42',
    'M16 33 C22 26 29 18 42 21 S79 28 99 20 S141 13 158 20 S179 27 184 33',
    'M1 24 C1 9 5 1 17 1 S74 1 100 1 S166 1 183 1 S199 10 199 24',
  ],
  [
    'M49 45 C56 45 60 49 69 46 S86 40 98 45 S116 49 129 44 S143 41 151 45',
    'M16 33 C23 35 29 43 42 40 S78 33 99 39 S141 45 158 39 S178 31 184 33',
    'M1 24 C1 39 5 47 17 47 S74 47 100 47 S166 47 183 47 S199 38 199 24',
  ],
];

export function createNotice(element, dock) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  element.innerHTML = `<span class="notice-glass" aria-hidden="true"></span>
    <svg class="notice-waves" aria-hidden="true" viewBox="0 0 200 48" preserveAspectRatio="none">
      ${waves.map(paths => `<path d="${paths[2]}" vector-effect="non-scaling-stroke">
        <animate attributeName="d" begin="indefinite" dur="480ms" values="${paths.join(';')}"
          keyTimes="0;.42;1" calcMode="spline" keySplines=".23 .6 .45 1;.2 .65 .3 1"/>
      </path>`).join('')}
    </svg><span class="notice-label"></span>`;
  const label = element.querySelector('.notice-label');
  const nativePopover = typeof element.showPopover === 'function';
  let timer, listeners, observer;

  function position() {
    const rect = dock?.getBoundingClientRect();
    const height = window.innerHeight;
    const width = document.documentElement.clientWidth;
    let center = width / 2, bottom = 20;
    if (rect?.height && rect.top < height && rect.bottom > 0) {
      center = rect.left + rect.width / 2;
      if (rect.top >= element.offsetHeight + 20) bottom = height - rect.top + 10;
      else bottom = Math.max(12, height - rect.bottom - 10 - element.offsetHeight);
    }
    const margin = element.offsetWidth / 2 + 12;
    element.style.left = Math.max(margin, Math.min(center, width - margin)) + 'px';
    element.style.setProperty('--notice-bottom', bottom + 'px');
  }

  function bringForward() {
    // A modal makes its siblings inert, including live regions.
    const dialogs = document.querySelectorAll('dialog[open]');
    const parent = document.activeElement?.closest('dialog[open]') || dialogs[dialogs.length - 1] || document.body;
    if (nativePopover && element.matches(':popover-open')) element.hidePopover();
    if (element.parentElement !== parent) parent.append(element);
    if (nativePopover) element.showPopover();
    position();
  }

  function layerChanged(event) {
    if (event.target === element) return;
    if (event.type === 'fullscreenchange' || event.target instanceof HTMLDialogElement ||
        (event.newState === 'open' && event.target.hasAttribute('popover'))) bringForward();
  }

  function hide() {
    listeners.abort();
    listeners = null;
    observer?.disconnect();
    if (nativePopover && element.matches(':popover-open')) element.hidePopover();
    element.hidden = true;
    if (element.parentElement !== document.body) document.body.append(element);
    label.textContent = '';
  }

  return function notify(message) {
    clearTimeout(timer);
    element.classList.remove('notice-in', 'notice-out');
    if (!listeners) {
      listeners = new AbortController();
      const options = {capture:true, passive:true, signal:listeners.signal};
      window.addEventListener('resize', position, options);
      document.addEventListener('scroll', position, options);
      for (const event of ['toggle', 'close', 'fullscreenchange']) document.addEventListener(event, layerChanged, options);
      if (dock) {
        observer ??= new ResizeObserver(position);
        observer.observe(dock);
        observer.observe(dock.parentElement);
      }
    }
    element.hidden = false;
    bringForward();
    label.textContent = message;
    position();
    element.classList.add('notice-in');
    if (!reducedMotion.matches) {
      for (const animation of element.querySelectorAll('animate')) animation.beginElement();
    }
    timer = setTimeout(() => {
      if (reducedMotion.matches) { hide(); return; }
      element.classList.add('notice-out');
      timer = setTimeout(hide, 160);
    }, 3500);
  };
}
