(() => {
  'use strict';

  function init() {

    const $ = id => document.getElementById(id);

    const reducedMotion =
      matchMedia('(prefers-reduced-motion: reduce)');

    // ============================================
    // ЧАТ
    // ============================================

    function initChat() {

      const form = $('chatForm');
      const input = $('messageInput');
      const messages = $('chatMessages');

      const button =
        form?.querySelector('.send-button');

      if (!form || !input || !messages || !button) {
        return;
      }

      button.type = 'submit';

      input.maxLength = 4000;
      input.setAttribute('enterkeyhint', 'send');
      input.setAttribute('aria-label', 'Сообщение');

      messages.setAttribute('role', 'log');
      messages.setAttribute('aria-live', 'polite');

      let history = [];

      let busy = false;
      let generation = 0;

      let puterPromise = null;

      let typingTimer = 0;
      let finishTyping = null;

      const originalButtonText = button.textContent.trim();

      const status = document.createElement('div');

      status.className = 'auth-hint';

      status.textContent =
        'Команды: /help · Для ответов ИИ используется Puter';

      form.before(status);

      function scrollDown(force = false) {

        const nearBottom =
          messages.scrollHeight -
          messages.scrollTop -
          messages.clientHeight < 110;

        if (force || nearBottom) {
          messages.scrollTop = messages.scrollHeight;
        }
      }

      function setBusy(value) {

        busy = value;

        button.disabled = value;

        button.textContent = value
          ? 'Думаю…'
          : originalButtonText;

        form.setAttribute(
          'aria-busy',
          String(value)
        );
      }

      function createMessage(sender) {

        const element = document.createElement('div');

        element.className =
          `message ${sender === 'user'
            ? 'user-message'
            : 'bot-message'}`;

        messages.appendChild(element);

        while (messages.childElementCount > 100) {
          messages.firstElementChild.remove();
        }

        return element;
      }

      function userMessage(text) {

        const element = createMessage('user');

        element.textContent = text;

        scrollDown(true);
      }

      function addCopyButton(element, text) {

        const copyButton = document.createElement('button');

        copyButton.type = 'button';
        copyButton.className = 'chat-copy';

        copyButton.textContent = '⧉ Копировать';

        copyButton.addEventListener('click', async () => {

          try {

            await navigator.clipboard.writeText(text);

            copyButton.textContent = '✓ Скопировано';

            setTimeout(() => {
              copyButton.textContent = '⧉ Копировать';
            }, 1800);

          } catch {

            copyButton.textContent =
              'Выдели текст вручную';
          }
        });

        element.appendChild(copyButton);
      }

      function botMessage(text, animate = true) {

        finishTyping?.();

        const element = createMessage('bot');

        const content = document.createElement('span');

        content.className = 'bot-content';

        element.appendChild(content);

        const fullText = 'Бо*: ' + String(text);

        if (
          !animate ||
          reducedMotion.matches ||
          fullText.length < 25
        ) {

          content.textContent = fullText;

          addCopyButton(element, text);

          scrollDown(true);

          return element;
        }

        const characters = Array.from(fullText);

        const step = Math.max(
          1,
          Math.ceil(characters.length / 100)
        );

        let index = 0;

        const skip = document.createElement('button');

        skip.type = 'button';
        skip.className = 'chat-copy';

        skip.textContent = '⏩ Показать целиком';

        element.appendChild(skip);

        content.setAttribute('aria-live', 'off');

        function finish() {

          clearTimeout(typingTimer);

          content.textContent = fullText;

          content.removeAttribute('aria-live');

          skip.remove();

          addCopyButton(element, text);

          finishTyping = null;

          scrollDown();
        }

        finishTyping = finish;

        skip.addEventListener('click', finish);

        function type() {

          index += step;

          if (index >= characters.length) {
            finish();
            return;
          }

          content.textContent =
            characters.slice(0, index).join('');

          scrollDown();

          typingTimer = setTimeout(type, 23);
        }

        scrollDown(true);
        type();

        return element;
      }

      function typingIndicator() {

        const element = createMessage('bot');

        element.classList.add('typing-indicator');

        element.setAttribute(
          'aria-label',
          'Нейросеть готовит ответ'
        );

        for (let i = 0; i < 3; i++) {

          const dot = document.createElement('span');

          dot.textContent = '●';

          element.appendChild(dot);
        }

        scrollDown(true);

        return element;
      }

      function clearChat() {

        generation++;

        history = [];

        clearTimeout(typingTimer);

        finishTyping = null;

        messages.replaceChildren();

        setBusy(false);

        botMessage(
          'История очищена. Теперь мы точно не знакомы. 😊',
          false
        );
      }

      // Puter загружается при первом обращении к ИИ.

      function loadPuter() {

        if (window.puter?.ai?.chat) {
          return Promise.resolve(window.puter);
        }

        if (puterPromise) return puterPromise;

        puterPromise = new Promise((resolve, reject) => {

          const script = document.createElement('script');

          script.src = 'https://js.puter.com/v2/';
          script.async = true;

          const timer = setTimeout(() => {

            script.remove();

            reject(
              new Error('Puter loading timeout')
            );

          }, 15000);

          script.onload = () => {

            clearTimeout(timer);

            if (window.puter?.ai?.chat) {
              resolve(window.puter);
            } else {
              reject(new Error('Puter API unavailable'));
            }
          };

          script.onerror = () => {

            clearTimeout(timer);

            script.remove();

            reject(
              new Error('Puter network error')
            );
          };

          document.head.appendChild(script);

        }).catch(error => {

          puterPromise = null;

          throw error;
        });

        return puterPromise;
      }

      function extractAnswer(response) {

        if (typeof response === 'string') {
          return response.trim();
        }

        const content =
          response?.message?.content ??
          response?.text ??
          response?.content ??
          response?.choices?.[0]?.message?.content;

        if (typeof content === 'string') {
          return content.trim();
        }

        if (Array.isArray(content)) {

          return content.map(part => {

            if (typeof part === 'string') return part;

            return typeof part?.text === 'string'
              ? part.text
              : '';

          }).join('\n').trim();
        }

        return '';
      }

      function getErrorMessage(error) {

        const text = [
          error?.message,
          error?.code,
          error?.status,
          error?.error?.message
        ].filter(Boolean).join(' ').toLowerCase();

        if (/401|auth|login|sign.in/.test(text)) {

          return (
            '🔐 Для работы ИИ нужна авторизация Puter. ' +
            'Разреши окно входа и повтори запрос.'
          );
        }

        if (/429|rate.limit|quota/.test(text)) {

          return (
            '⏳ Превышен лимит запросов. ' +
            'Попробуй чуть позже.'
          );
        }

        if (/network|timeout|failed.to.fetch/.test(text)) {

          return (
            '🌐 Не удалось подключиться к Puter. ' +
            'Проверь интернет или блокировщик контента.'
          );
        }

        return (
          'Нейросеть временно ушла тестировать прод. ' +
          'Попробуй ещё раз чуть позже.'
        );
      }

      function getContext(text) {

        const selected = [];

        let length = text.length;

        for (
          let i = history.length - 2;
          i >= 0 && selected.length < 16;
          i -= 2
        ) {

          const user = history[i];
          const assistant = history[i + 1];

          const pairLength =
            user.content.length +
            assistant.content.length;

          if (length + pairLength > 18000) {
            break;
          }

          length += pairLength;

          selected.unshift(user, assistant);
        }

        return [
          ...selected,
          {
            role: 'user',
            content: text
          }
        ];
      }

      // ============================================
      // ЛОКАЛЬНЫЕ КОМАНДЫ
      // ============================================

      function runCommand(command) {

        const theme = window.themeSwitcher;

        const network = window.synapse;

        switch (command) {

          case '/help':
          case '/помощь':

            botMessage(
`Доступные команды:

/clear — очистить чат
/light — светлая тема
/dark — нейронная тема
/matrix — контрастная тема
/nova — космический симулятор
/eco — энергосбережение
/fx — включить эффекты
/nofx — выключить эффекты
/fps — производительность фона
/qa — диагностика браузера
/bug — найти баг
/resetui — вернуть переключатель тем

Некоторые команды засекречены.`
            );

            return true;

          case '/light':

            theme?.setTheme('light');

            botMessage('Да будет свет! ☀️');

            return true;

          case '/dark':

            theme?.setTheme('dark');

            botMessage(
              'Нейронная сеть активирована. 🌌'
            );

            return true;

          case '/matrix':

            theme?.setTheme('contrast');

            botMessage(
              'Добро пожаловать в реальность, тестировщик.'
            );

            return true;

          case '/eco':

            network?.setMode('eco');

            botMessage(
              '🔋 Энергосберегающий режим включён.'
            );

            return true;

          case '/fx':

            network?.setMode('auto');

            botMessage(
              '✨ Автоматический режим эффектов включён.'
            );

            return true;

          case '/nofx':

            network?.setMode('off');

            botMessage(
              'Эффекты отключены. Теперь всё серьёзно.'
            );

            return true;

          case '/resetui':

            theme?.resetPosition();

            botMessage(
              'Переключатель вернулся на базу.'
            );

            return true;

          case '/fps': {

            const stats = network?.stats();

            if (!stats) {

              botMessage(
                'Нейронный движок не обнаружен.'
              );

              return true;
            }

            botMessage(
`SYNAPSE 2.0

FPS фона: ${stats.fps}
Нейронов: ${stats.nodes}
Импульсов: ${stats.impulses}
Множитель качества: ${stats.quality}%
Режим: ${stats.mode}
Устройство: ${stats.mobile ? 'Mobile' : 'Desktop'}
Анимация: ${stats.active ? 'ON' : 'OFF'}`,
              false
            );

            return true;
          }

          case '/qa': {

            const storage = (() => {
              try {
                return !!localStorage;
              } catch {
                return false;
              }
            })();

            botMessage(
`QA DIAGNOSTICS

Viewport: ${innerWidth} × ${innerHeight}
Экран: ${screen.width} × ${screen.height}
Pixel Ratio: ${devicePixelRatio}
Логических ядер: ${navigator.hardwareConcurrency || 'N/A'}
Сенсорных точек: ${navigator.maxTouchPoints || 0}
HTTPS: ${isSecureContext ? 'YES' : 'NO'}
LocalStorage: ${storage ? 'Доступен' : 'Недоступен'}
Сеть: ${navigator.onLine ? 'Online' : 'Offline'}
Язык: ${navigator.language}
Тема: ${theme?.getCurrentTheme() || 'N/A'}
Reduced Motion: ${reducedMotion.matches ? 'ON' : 'OFF'}

Статус: Works on my machine™`,
              false
            );

            return true;
          }

          case '/bug': {

            const bugs = [

              'BUG-001: Пользователь прочитал инструкцию. Воспроизвести повторно не удалось.',

              'BUG-002: После исправления одного бага появилось три новых. Ожидаемое поведение.',

              'BUG-003: На тестовом стенде всё работает. Статус: Won’t Fix.',

              'BUG-004: После релиза в пятницу разработчик перестал отвечать.',

              'BUG-005: Обнаружено четыре кнопки рулетки. Решение: добавить пятую.',

              'BUG-006: Нейросеть стала писать баг-репорты на тестировщика.',

              'BUG-007: При попытке найти смысл жизни получен HTTP 404.',

              'BUG-008: Пользователь нажал кнопку. Никто не предполагал такого сценария.'
            ];

            botMessage(
              bugs[Math.floor(Math.random() * bugs.length)]
            );

            return true;
          }

          case '/supernova':

            theme?.setTheme('dark');

            network?.setMode('auto');

            network?.supernova();

            botMessage(
              '⚡ SYNAPSE OVERDRIVE // 10 секунд до стабилизации.'
            );

            return true;

          case '/guts':

            botMessage(
              'Меч слишком велик, чтобы называться мечом. ' +
              'А баг слишком стабилен, чтобы называться багом.'
            );

            return true;

          case '/sudo':

            botMessage(
              'Пользователь не входит в группу разработчиков. ' +
              'Инцидент будет зарегистрирован в Jira.'
            );

            return true;

          case '/nova': {

            finishTyping?.();

            const element = createMessage('bot');

            const link = document.createElement('a');

            link.href = './game/Nova.html';

            link.textContent =
              '🚀 NOVA // EVENT HORIZON — Запустить';

            link.className = 'chat-game-link';

            element.appendChild(link);

            scrollDown(true);

            return true;
          }

          default:

            return false;
        }
      }

      // ============================================
      // ОТПРАВКА СООБЩЕНИЙ
      // ============================================

      async function sendMessage() {

        const text = input.value.trim();

        if (!text) return;

        const command = text.toLowerCase();

        if (
          command === '/clear' ||
          command === '/очистить'
        ) {

          input.value = '';

          clearChat();

          return;
        }

        if (busy) return;

        input.value = '';

        finishTyping?.();

        userMessage(text);

        if (runCommand(command)) return;

        if (!navigator.onLine) {

          botMessage(
            'Нет подключения к интернету. ' +
            'Локальные команды всё ещё работают: /help',
            false
          );

          return;
        }

        setBusy(true);

        const requestGeneration = ++generation;

        const indicator = typingIndicator();

        let timeoutID;

        try {

          status.textContent = 'Подключение к Puter…';

          const puter = await loadPuter();

          if (requestGeneration !== generation) return;

          status.textContent = 'Нейросеть готовит ответ…';

          const request = puter.ai.chat(
            getContext(text),
            {
              model: 'gpt-4o-mini',
              stream: false
            }
          );

          const timeout = new Promise((_, reject) => {

            timeoutID = setTimeout(() => {
              reject(new Error('AI response timeout'));
            }, 90000);
          });

          const response = await Promise.race([
            request,
            timeout
          ]);

          if (requestGeneration !== generation) return;

          const answer = extractAnswer(response);

          if (!answer) {

            throw new Error(
              'Unsupported AI response format'
            );
          }

          history.push(
            {
              role: 'user',
              content: text
            },
            {
              role: 'assistant',
              content: answer
            }
          );

          if (history.length > 20) {
            history = history.slice(-20);
          }

          indicator.remove();

          botMessage(answer);

        } catch (error) {

          if (requestGeneration !== generation) return;

          console.error('AI error:', error);

          indicator.remove();

          const element = botMessage(
            getErrorMessage(error),
            false
          );

          element.classList.add('error');

        } finally {

          clearTimeout(timeoutID);

          indicator.remove();

          if (requestGeneration === generation) {

            setBusy(false);

            status.textContent =
              'Команды: /help · Для ответов ИИ используется Puter';
          }
        }
      }

      form.addEventListener('submit', event => {

        event.preventDefault();

        sendMessage();
      });

      input.addEventListener('keydown', event => {

        if (
          event.key === 'Enter' &&
          !event.isComposing &&
          busy &&
          ['/clear', '/очистить'].includes(
            input.value.trim().toLowerCase()
          )
        ) {
          event.preventDefault();
          sendMessage();
        }
      });

      const clearButton = document.createElement('button');

      clearButton.type = 'button';
      clearButton.className = 'chat-clear';

      clearButton.textContent = 'Очистить чат';

      clearButton.addEventListener('click', () => {

        input.value = '';

        clearChat();

        status.textContent =
          'Команды: /help · Для ответов ИИ используется Puter';
      });

      form.after(clearButton);
    }

    // ============================================
    // ГАЛЕРЕЯ СЕРТИФИКАТОВ
    // ============================================

    function initGallery() {

      const modal = $('achievementModal');
      const image = $('modalImage');

      const closeButton =
        document.querySelector('.achievement-modal-close');

      const figures = Array.from(
        document.querySelectorAll(
          '.achievements-gallery figure'
        )
      );

      if (!modal || !image || !closeButton) return;

      let index = 0;
      let previousFocus;
      let previousOverflow = '';

      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', 'Просмотр сертификата');

      closeButton.setAttribute('role', 'button');
      closeButton.setAttribute('tabindex', '0');
      closeButton.setAttribute('aria-label', 'Закрыть');

      function showImage(nextIndex) {

        if (!figures.length) return;

        index =
          (nextIndex + figures.length) % figures.length;

        const figure = figures[index];

        const thumbnail = figure.querySelector('img');

        image.src =
          figure.dataset.image || thumbnail.src;

        image.alt =
          thumbnail.alt || 'Сертификат';
      }

      function open(index) {

        previousFocus = document.activeElement;

        previousOverflow = document.body.style.overflow;

        showImage(index);

        modal.classList.add('active');

        document.body.style.overflow = 'hidden';

        closeButton.focus();
      }

      function close() {

        if (!modal.classList.contains('active')) return;

        modal.classList.remove('active');

        document.body.style.overflow = previousOverflow;

        previousFocus?.focus?.();
      }

      figures.forEach((figure, i) => {

        const thumbnail = figure.querySelector('img');

        if (!thumbnail) return;

        thumbnail.loading = 'lazy';
        thumbnail.decoding = 'async';

        thumbnail.tabIndex = 0;

        thumbnail.setAttribute('role', 'button');

        thumbnail.addEventListener('click', () => {
          open(i);
        });

        thumbnail.addEventListener('keydown', event => {

          if (event.key === 'Enter' || event.key === ' ') {

            event.preventDefault();

            open(i);
          }
        });
      });

      closeButton.addEventListener('click', close);

      closeButton.addEventListener('keydown', event => {

        if (event.key === 'Enter' || event.key === ' ') {

          event.preventDefault();

          close();
        }
      });

      modal.addEventListener('click', event => {

        if (event.target === modal) {
          close();
        }
      });

      document.addEventListener('keydown', event => {

        if (!modal.classList.contains('active')) return;

        if (event.key === 'Escape') {
          close();
        }

        if (event.key === 'ArrowRight') {
          showImage(index + 1);
        }

        if (event.key === 'ArrowLeft') {
          showImage(index - 1);
        }

        if (event.key === 'Tab') {
          event.preventDefault();
          closeButton.focus();
        }
      });

      let startX = 0;
      let startY = 0;

      image.addEventListener('touchstart', event => {

        startX = event.touches[0].clientX;
        startY = event.touches[0].clientY;

      }, { passive: true });

      image.addEventListener('touchend', event => {

        const dx =
          event.changedTouches[0].clientX - startX;

        const dy =
          event.changedTouches[0].clientY - startY;

        if (Math.abs(dx) > 65 && Math.abs(dy) < 55) {
          showImage(index + (dx < 0 ? 1 : -1));
        }

      }, { passive: true });
    }

    // ============================================
    // ПРОКРУТКА К РАЗДЕЛУ ОБО МНЕ
    // ============================================

    function initIntro() {

      const heading = $('intro-heading');

      const content =
        document.querySelector('.intro-content');

      if (!heading || !content) return;

      heading.tabIndex = 0;

      heading.setAttribute('role', 'button');

      function scroll() {

        content.scrollIntoView({
          behavior: reducedMotion.matches
            ? 'instant'
            : 'smooth',
          block: 'start'
        });
      }

      heading.addEventListener('click', scroll);

      heading.addEventListener('keydown', event => {

        if (event.key === 'Enter' || event.key === ' ') {

          event.preventDefault();
          scroll();
        }
      });
    }

    // ============================================
    // УВЕДОМЛЕНИЯ
    // ============================================

    let toastTimer;

    function toast(text) {

      let element = $('gutsToast');

      if (!element) {

        element = document.createElement('div');

        element.id = 'gutsToast';

        element.setAttribute('role', 'status');

        document.body.appendChild(element);
      }

      element.textContent = text;

      element.classList.add('visible');

      clearTimeout(toastTimer);

      toastTimer = setTimeout(() => {
        element.classList.remove('visible');
      }, 3300);
    }

    window.gutsToast = toast;

    // ============================================
    // ПАСХАЛКИ
    // ============================================

    function initEasterEggs() {

      const heading =
        document.querySelector('.hero-image .heading');

      if (heading) {

        let clicks = 0;
        let timer;

        heading.addEventListener('click', () => {

          clicks++;

          clearTimeout(timer);

          timer = setTimeout(() => {
            clicks = 0;
          }, 2300);

          if (clicks === 5) {

            clicks = 0;

            window.themeSwitcher?.setTheme('dark');

            window.synapse?.setMode('auto');

            window.synapse?.supernova();

            toast(
              '🏆 Ачивка: Чёрный мечник пробуждён'
            );
          }
        });
      }

      const sequence = [
        'ArrowUp',
        'ArrowUp',
        'ArrowDown',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'ArrowLeft',
        'ArrowRight',
        'KeyB',
        'KeyA'
      ];

      let progress = 0;

      document.addEventListener('keydown', event => {

        if (
          event.target.closest?.(
            'input,textarea,select,[contenteditable]'
          )
        ) return;

        if (event.repeat) return;

        if (event.code === sequence[progress]) {

          progress++;

          if (progress === sequence.length) {

            progress = 0;

            window.themeSwitcher?.setTheme('contrast');

            toast(
              '🏆 SECRET UNLOCKED: Senior QA Engineer'
            );
          }

        } else {

          progress =
            event.code === sequence[0] ? 1 : 0;
        }
      });

      // Четыре кнопки рулетки — это фича.

      const rouletteButtons = Array.from(
        document.querySelectorAll('.open-roulette-btn')
      );

      const discovered = new Set();

      rouletteButtons.forEach((button, index) => {

        button.addEventListener('click', () => {

          discovered.add(index);

          if (
            discovered.size === rouletteButtons.length &&
            rouletteButtons.length >= 4
          ) {

            discovered.clear();

            toast(
              '🏆 Ачивка: Нажал всё, что можно. Настоящий QA!'
            );

            window.synapse?.supernova();
          }
        });
      });
    }

    // Изолированная инициализация модулей.

    const modules = [
      initChat,
      initGallery,
      initIntro,
      initEasterEggs
    ];

    for (const module of modules) {

      try {
        module();
      } catch (error) {
        console.error(
          `Ошибка модуля ${module.name}:`,
          error
        );
      }
    }

    console.info(
      '%c GUTS // QA ENGINE ONLINE ',
      'color:#6effd0;background:#090e18;' +
      'font-size:16px;padding:12px;'
    );

    console.info(
      'Нашёл консоль? Отлично. Теперь попробуй /bug в чате.'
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
