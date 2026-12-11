import { EXAMPLE_PROGRAMS } from './examples.js';

/**
 * Top bar with accessible dropdown menus (File, Examples, View, Help),
 * status badge (Ready / Running / Paused / Done / Error), and Cycle counter.
 */
export class Topbar {
    #menubarEl;
    #menuTriggers = [];
    #examplesMenuEl;
    #statusBadgeEl;
    #cycleEl;
    #openMenuId = null;

    #viewState = {
        historyOpen: false,
        numberFormat: 'dec',
        animationEnabled: true
    };

    constructor(elements, bus, actions) {
        this.#menubarEl = elements.menubarEl;
        this.#menuTriggers = Array.from(elements.menubarEl.querySelectorAll('.menu-trigger'));
        this.#examplesMenuEl = elements.examplesMenuEl;
        this.#statusBadgeEl = elements.statusBadgeEl;
        this.#cycleEl = elements.cycleEl;

        this.#populateExamples(actions);
        this.#bindMenuInteractions(actions);

        bus.on('cpu:status', ({ status, cycleCount }) => {
            const label = status === 'Halted' ? 'Done' : status;
            this.#statusBadgeEl.textContent = label;
            this.#statusBadgeEl.className = `status-badge status-${label.toLowerCase()}`;
            if (typeof cycleCount === 'number') {
                this.#cycleEl.textContent = `Cycle: ${cycleCount}`;
            }
        });

        bus.on('cpu:step', ({ snapshot }) => {
            this.#cycleEl.textContent = `Cycle: ${snapshot.cycleCount}`;
        });

        bus.on('cpu:reset', ({ snapshot }) => {
            this.#cycleEl.textContent = `Cycle: ${snapshot.cycleCount}`;
        });

        bus.on('program:loaded', ({ snapshot }) => {
            this.#cycleEl.textContent = `Cycle: ${snapshot.cycleCount}`;
        });
    }

    syncViewState(partial) {
        this.#viewState = { ...this.#viewState, ...partial };
        const items = this.#menubarEl.querySelectorAll('[data-view-check]');
        for (const item of items) {
            const key = item.dataset.viewCheck;
            let checked = false;
            if (key === 'history') checked = this.#viewState.historyOpen;
            if (key === 'animation') checked = this.#viewState.animationEnabled;
            if (key.startsWith('fmt-')) checked = this.#viewState.numberFormat === key.slice(4);
            item.setAttribute('aria-checked', String(checked));
            item.classList.toggle('is-checked', checked);
        }
    }

    closeAllMenus() {
        this.#openMenuId = null;
        for (const trigger of this.#menuTriggers) {
            trigger.setAttribute('aria-expanded', 'false');
            const menu = document.getElementById(trigger.getAttribute('aria-controls'));
            if (menu) menu.hidden = true;
        }
    }

    #populateExamples(actions) {
        this.#examplesMenuEl.innerHTML = '';
        for (const ex of EXAMPLE_PROGRAMS) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'menu-item';
            btn.setAttribute('role', 'menuitem');
            btn.textContent = ex.title;
            btn.addEventListener('click', () => {
                this.closeAllMenus();
                actions.onSelectExample(ex.id);
            });
            this.#examplesMenuEl.appendChild(btn);
        }
    }

    #bindMenuInteractions(actions) {
        for (let i = 0; i < this.#menuTriggers.length; i++) {
            const trigger = this.#menuTriggers[i];
            const menuId = trigger.getAttribute('aria-controls');
            const menu = document.getElementById(menuId);

            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const willOpen = this.#openMenuId !== menuId;
                this.closeAllMenus();
                if (willOpen && menu) {
                    this.#openMenuId = menuId;
                    trigger.setAttribute('aria-expanded', 'true');
                    menu.hidden = false;
                }
            });

            trigger.addEventListener('keydown', (e) => {
                if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.closeAllMenus();
                    this.#openMenuId = menuId;
                    trigger.setAttribute('aria-expanded', 'true');
                    menu.hidden = false;
                    menu.querySelector('.menu-item')?.focus();
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    this.#menuTriggers[(i + 1) % this.#menuTriggers.length].focus();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    this.#menuTriggers[(i - 1 + this.#menuTriggers.length) % this.#menuTriggers.length].focus();
                }
            });

            menu?.addEventListener('keydown', (e) => {
                const items = Array.from(menu.querySelectorAll('.menu-item'));
                const idx = items.indexOf(document.activeElement);
                if (e.key === 'Escape') {
                    e.preventDefault();
                    this.closeAllMenus();
                    trigger.focus();
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    items[(idx + 1) % items.length]?.focus();
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    items[(idx - 1 + items.length) % items.length]?.focus();
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    const nextTrigger = this.#menuTriggers[(i + 1) % this.#menuTriggers.length];
                    nextTrigger.click();
                    document.getElementById(nextTrigger.getAttribute('aria-controls'))?.querySelector('.menu-item')?.focus();
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const prevTrigger = this.#menuTriggers[(i - 1 + this.#menuTriggers.length) % this.#menuTriggers.length];
                    prevTrigger.click();
                    document.getElementById(prevTrigger.getAttribute('aria-controls'))?.querySelector('.menu-item')?.focus();
                }
            });
        }

        this.#menubarEl.addEventListener('click', (e) => {
            const item = e.target.closest('[data-action]');
            if (!item) return;
            const action = item.dataset.action;
            this.closeAllMenus();
            actions.onMenuAction(action);
        });

        document.addEventListener('click', (e) => {
            if (!this.#menubarEl.contains(e.target)) {
                this.closeAllMenus();
            }
        });
    }
}
