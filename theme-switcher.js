(() => {
  'use strict';

  if (window.themeSwitcherInitialized) return;

  window.themeSwitcherInitialized = true;

  function init() {

    const body = document.body;

    const widget =
      document.querySelector('.theme-switcher');

    const radios = Array.from(
      document.querySelectorAll('input[name="theme"]')
    );

    const themes = ['light', 'dark', 'contrast'];

    const systemTheme =
      matchMedia('(prefers-color-scheme: dark)');

    const themeColors = {
      light: '#f2f4f6',
      dark: '#0b0718',
      contrast: '#000000'
    };

    const THEME_KEY = 'siteTheme';
    const POSITION_KEY = 'themeSwitcherPositionV2';

    let currentTheme = 'light';

    function read(key) {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    }

    function write(key, value) {
      try {
        localStorage.setItem(key, value);
      } catch {}
    }

    function remove(key) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }

    function setMeta(name, content) {

      let meta =
        document.querySelector(`meta[name="${name}"]`);

      if (!meta) {

        meta = document.createElement('meta');
        meta.name = name;

        document.head.appendChild(meta);
      }

      meta.content = content;
    }

    function applyTheme(theme, save = false) {

      if (!themes.includes(theme)) return;

      currentTheme = theme;

      body.classList.toggle(
        'dark-theme',
        theme === 'dark'
      );

      body.classList.toggle(
        'contrast-theme',
        theme === 'contrast'
      );

      document.documentElement.dataset.theme = theme;

      document.documentElement.style.colorScheme =
        theme === 'light' ? 'light' : 'dark';

      setMeta(
        'color-scheme',
        theme === 'light' ? 'light' : 'dark'
      );

      setMeta('theme-color', themeColors[theme]);

      radios.forEach(radio => {
        radio.checked = radio.value === theme;
      });

      if (save) {
        write(THEME_KEY, theme);
      }

      document.dispatchEvent(
        new CustomEvent('themeChanged', {
          detail: { theme }
        })
      );
    }

    function getPreferredTheme() {

      const saved = read(THEME_KEY);

      return themes.includes(saved)
        ? saved
        : systemTheme.matches ? 'dark' : 'light';
    }

    radios.forEach(radio => {

      radio.addEventListener('change', () => {

        if (radio.checked) {
          applyTheme(radio.value, true);
        }
      });
    });

    applyTheme(getPreferredTheme());

    systemTheme.addEventListener?.('change', () => {

      if (!read(THEME_KEY)) {
        applyTheme(getPreferredTheme());
      }
    });

    if (widget) {

      let drag = null;
      let preventClick = false;

      let moveFrame = 0;

      let position = {
        x: 12,
        y: 12
      };

      function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      }

      function getBounds() {

        return {
          maxX: Math.max(
            6,
            window.innerWidth - widget.offsetWidth - 6
          ),

          maxY: Math.max(
            6,
            window.innerHeight - widget.offsetHeight - 6
          )
        };
      }

      function updatePosition(x, y, bounds = getBounds()) {

        position.x = clamp(x, 6, bounds.maxX);
        position.y = clamp(y, 6, bounds.maxY);

        widget.style.left = `${position.x}px`;
        widget.style.top = `${position.y}px`;
      }

      function savePosition() {

        const bounds = getBounds();

        write(
          POSITION_KEY,
          JSON.stringify({
            x: position.x / bounds.maxX,
            y: position.y / bounds.maxY
          })
        );
      }

      function restorePosition() {

        try {

          const saved = JSON.parse(read(POSITION_KEY));

          if (
            saved &&
            Number.isFinite(saved.x) &&
            Number.isFinite(saved.y)
          ) {

            const bounds = getBounds();

            updatePosition(
              saved.x * bounds.maxX,
              saved.y * bounds.maxY,
              bounds
            );

            return;
          }

        } catch {}

        updatePosition(12, 12);
      }

      widget.addEventListener('pointerdown', event => {

        if (!event.isPrimary || event.button !== 0) return;

        preventClick = false;

        const rect = widget.getBoundingClientRect();

        drag = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          left: rect.left,
          top: rect.top,
          bounds: getBounds(),
          moved: false
        };
      });

      window.addEventListener('pointermove', event => {

        if (!drag || event.pointerId !== drag.id) return;

        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;

        if (!drag.moved && dx * dx + dy * dy < 49) {
          return;
        }

        if (!drag.moved) {

          drag.moved = true;
          preventClick = true;

          widget.classList.add('dragging');

          try {
            widget.setPointerCapture(event.pointerId);
          } catch {}
        }

        drag.nextX = drag.left + dx;
        drag.nextY = drag.top + dy;

        if (!moveFrame) {

          moveFrame = requestAnimationFrame(() => {

            moveFrame = 0;

            if (drag?.moved) {
              updatePosition(
                drag.nextX,
                drag.nextY,
                drag.bounds
              );
            }
          });
        }

      }, { passive: true });

      function endDrag(event) {

        if (!drag || event.pointerId !== drag.id) return;

        if (drag.moved) {

          updatePosition(
            drag.nextX,
            drag.nextY,
            drag.bounds
          );

          savePosition();
        }

        if (moveFrame) {
          cancelAnimationFrame(moveFrame);
          moveFrame = 0;
        }

        widget.classList.remove('dragging');

        drag = null;

        setTimeout(() => {
          preventClick = false;
        }, 100);
      }

      window.addEventListener('pointerup', endDrag);
      window.addEventListener('pointercancel', endDrag);

      widget.addEventListener('click', event => {

        if (preventClick) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }

      }, true);

      widget.addEventListener('dblclick', event => {

        if (event.target.closest('label,input')) return;

        remove(POSITION_KEY);
        updatePosition(12, 12);
      });

      let timer;

      window.addEventListener('resize', () => {

        clearTimeout(timer);

        timer = setTimeout(() => {
          restorePosition();
        }, 150);

      }, { passive: true });

      widget.resetPosition = () => {
        remove(POSITION_KEY);
        updatePosition(12, 12);
      };

      restorePosition();
    }

    window.addEventListener('storage', event => {

      if (event.key === THEME_KEY) {
        applyTheme(getPreferredTheme());
      }
    });

    window.themeSwitcher = {

      getCurrentTheme() {
        return currentTheme;
      },

      setTheme(theme) {
        applyTheme(theme, true);
      },

      getAvailableThemes() {
        return [...themes];
      },

      clearSavedTheme() {
        remove(THEME_KEY);
        applyTheme(getPreferredTheme());
      },

      resetPosition() {
        widget?.resetPosition?.();
      },

      cycle() {

        const index = themes.indexOf(currentTheme);

        applyTheme(
          themes[(index + 1) % themes.length],
          true
        );
      }
    };

    console.info(
      '%c Theme engine 2.0 online ',
      'background:#151025;color:#a8d0ff;padding:6px;'
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {
      once: true
    });
  } else {
    init();
  }

})();
