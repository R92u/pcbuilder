const key = 'pcmaker-animations';

export class MotionPreference extends EventTarget {
  #view;
  #off = false;

  constructor(view) {
    super();
    this.#view = view;
    const restore = () => {
      try { this.#apply(view.localStorage.getItem(key) === 'off'); } catch {}
    };
    if (!view) return;
    restore();
    view.addEventListener('storage', event => {
      if (event.key === key || event.key === null) this.#apply(event.newValue === 'off');
    });
    view.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  }

  get matches() { return this.#off; }

  setEnabled(enabled) {
    this.#apply(!enabled);
    try {
      if (enabled) this.#view.localStorage.removeItem(key);
      else this.#view.localStorage.setItem(key, 'off');
    } catch {}
  }

  #apply(off) {
    if (this.#off === off) return;
    this.#off = off;
    const root = this.#view.document.documentElement;
    if (off) root.dataset.motion = 'off';
    else delete root.dataset.motion;
    this.dispatchEvent(new Event('change'));
  }
}

export const reducedMotion = new MotionPreference(globalThis.window);
