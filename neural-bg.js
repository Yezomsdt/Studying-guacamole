(() => {
  'use strict';

  if (window.__synapseInitialized) return;
  window.__synapseInitialized = true;

  function init() {

    const mobile =
      matchMedia('(pointer: coarse)').matches ||
      /Android|iPhone|iPad/i.test(navigator.userAgent);

    const reducedMotion =
      matchMedia('(prefers-reduced-motion: reduce)');

    const canvas = document.createElement('canvas');

    canvas.id = 'neuralCanvas';
    canvas.setAttribute('aria-hidden', 'true');

    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100%',
      height: '100%',
      zIndex: '-2',
      pointerEvents: 'none',
      display: 'none'
    });

    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d', {
      alpha: true
    });

    if (!ctx) {
      canvas.remove();
      return;
    }

    const TAU = Math.PI * 2;

    const colors = [
      '#69DFFF',
      '#AB8CFF',
      '#76FFE2',
      '#FF91D0',
      '#9ABCFF',
      '#E2EFFF'
    ];

    let width = 1;
    let height = 1;

    let nodes = [];
    let impulses = [];
    let waves = [];

    let sprites = [];

    let quality = 1;
    let fps = 0;

    let animationID = 0;

    let lastFrame = 0;
    let performanceStart = 0;
    let frameCounter = 0;

    let slowIntervals = 0;

    let resizeTimer;
    let scrollTimer;

    let scrolling = false;
    let disabled = false;
    let eco = false;

    let supernovaUntil = 0;

    let time = 0;

    const pointer = {
      x: -1000,
      y: -1000,
      active: false
    };

    const connectionDistance = mobile ? 125 : 165;

    const grid = new Map();

    function random(min, max) {
      return min + Math.random() * (max - min);
    }

    function clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function readSettings() {
      try {
        const mode = localStorage.getItem('synapseMode');

        eco = mode === 'eco';
        disabled = mode === 'off';
      } catch {}
    }

    function saveSettings() {
      try {
        localStorage.setItem(
          'synapseMode',
          disabled ? 'off' : eco ? 'eco' : 'auto'
        );
      } catch {}
    }

    readSettings();

    function createSprite(color) {

      const image = document.createElement('canvas');

      image.width = 64;
      image.height = 64;

      const c = image.getContext('2d');

      const gradient = c.createRadialGradient(
        32, 32, 0,
        32, 32, 32
      );

      gradient.addColorStop(0, '#FFFFFF');
      gradient.addColorStop(0.07, color);
      gradient.addColorStop(0.16, color + 'CC');
      gradient.addColorStop(0.34, color + '48');
      gradient.addColorStop(0.65, color + '15');
      gradient.addColorStop(1, color + '00');

      c.fillStyle = gradient;
      c.fillRect(0, 0, 64, 64);

      return image;
    }

    sprites = colors.map(createSprite);

    function createNode() {

      const angle = random(0, TAU);
      const speed = random(4, mobile ? 12 : 17);

      return {
        x: random(0, width),
        y: random(0, height),

        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,

        size: random(13, 27),

        color: Math.floor(Math.random() * colors.length),

        phase: random(0, TAU),

        energy: 0,

        depth: random(0.55, 1)
      };
    }

    function getNodeCount() {

      const area = width * height;

      const base = mobile
        ? clamp(Math.round(area / 11500), 22, 42)
        : clamp(Math.round(area / 18500), 55, 115);

      const factor = eco ? 0.65 : quality;

      return Math.max(14, Math.round(base * factor));
    }

    function syncNodeCount() {

      const count = getNodeCount();

      while (nodes.length < count) {
        nodes.push(createNode());
      }

      if (nodes.length > count) {
        nodes.length = count;
        impulses.length = 0;
      }
    }

    function resize() {

      const oldWidth = width;
      const oldHeight = height;

      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);

      const ratio = eco
        ? 0.8
        : mobile
          ? 1
          : Math.min(window.devicePixelRatio || 1, 1.35);

      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);

      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

      for (const node of nodes) {
        node.x = clamp(node.x * width / oldWidth, 0, width);
        node.y = clamp(node.y * height / oldHeight, 0, height);
      }

      syncNodeCount();

      if (isVisible()) {
        render(0);
      }
    }

    function isDark() {
      return document.body.classList.contains('dark-theme');
    }

    function isVisible() {

      const modal =
        document.getElementById('achievementModal');

      return (
        isDark() &&
        !disabled &&
        !document.hidden &&
        !modal?.classList.contains('active')
      );
    }

    function canAnimate() {

      return (
        isVisible() &&
        !reducedMotion.matches &&
        !scrolling
      );
    }

    function stop() {

      if (animationID) {
        cancelAnimationFrame(animationID);
      }

      animationID = 0;
      lastFrame = 0;
      performanceStart = 0;
      frameCounter = 0;
    }

    function refresh() {

      stop();

      canvas.style.display =
        isDark() && !disabled ? 'block' : 'none';

      if (!isVisible()) return;

      render(0);

      if (canAnimate()) {
        animationID = requestAnimationFrame(loop);
      }
    }

    function updateNode(node, dt) {

      node.x += node.vx * dt * node.depth;
      node.y += node.vy * dt * node.depth;

      if (node.x < 0 || node.x > width) {
        node.vx *= -1;
        node.x = clamp(node.x, 0, width);
      }

      if (node.y < 0 || node.y > height) {
        node.vy *= -1;
        node.y = clamp(node.y, 0, height);
      }

      node.energy = Math.max(0, node.energy - dt * 1.7);

      if (pointer.active && !eco) {

        const dx = pointer.x - node.x;
        const dy = pointer.y - node.y;

        const distanceSquared = dx * dx + dy * dy;

        if (distanceSquared < 22500) {
          node.energy = Math.max(
            node.energy,
            1 - distanceSquared / 22500
          );
        }
      }
    }

    function buildGrid() {

      grid.clear();

      const columns =
        Math.ceil(width / connectionDistance) + 3;

      for (let i = 0; i < nodes.length; i++) {

        const node = nodes[i];

        const gx =
          Math.floor(node.x / connectionDistance) + 1;

        const gy =
          Math.floor(node.y / connectionDistance) + 1;

        const key = gx + gy * columns;

        let cell = grid.get(key);

        if (!cell) {
          cell = [];
          grid.set(key, cell);
        }

        cell.push(i);
      }

      return columns;
    }

    function drawConnections(dt) {

      const columns = buildGrid();

      const maxDistanceSquared =
        connectionDistance * connectionDistance;

      const paths = [
        new Path2D(),
        new Path2D(),
        new Path2D()
      ];

      const supernova =
        performance.now() < supernovaUntil;

      for (let i = 0; i < nodes.length; i++) {

        const a = nodes[i];

        const gx =
          Math.floor(a.x / connectionDistance) + 1;

        const gy =
          Math.floor(a.y / connectionDistance) + 1;

        for (let oy = -1; oy <= 1; oy++) {

          for (let ox = -1; ox <= 1; ox++) {

            const cell = grid.get(
              gx + ox + (gy + oy) * columns
            );

            if (!cell) continue;

            for (const j of cell) {

              if (j <= i) continue;

              const b = nodes[j];

              const dx = a.x - b.x;
              const dy = a.y - b.y;

              const distanceSquared = dx * dx + dy * dy;

              if (distanceSquared >= maxDistanceSquared) {
                continue;
              }

              const strength =
                1 - distanceSquared / maxDistanceSquared;

              const bucket =
                strength > 0.67 ? 2 :
                strength > 0.33 ? 1 : 0;

              paths[bucket].moveTo(a.x, a.y);
              paths[bucket].lineTo(b.x, b.y);

              if (
                dt > 0 &&
                !eco &&
                impulses.length < (mobile ? 6 : 14) &&
                Math.random() < dt * (supernova ? 0.3 : 0.025)
              ) {

                impulses.push({
                  a,
                  b,
                  progress: 0,
                  speed: random(0.6, 1.55),
                  color: a.color
                });
              }
            }
          }
        }
      }

      ctx.lineWidth = supernova ? 1.2 : 0.8;

      for (let i = 0; i < paths.length; i++) {

        ctx.globalAlpha =
          (0.09 + i * 0.11) *
          (eco ? 0.7 : 1);

        ctx.strokeStyle = supernova
          ? '#FFBC70'
          : '#91CBFF';

        ctx.stroke(paths[i]);
      }

      ctx.globalAlpha = 1;
    }

    function drawNodes() {

      const supernova =
        performance.now() < supernovaUntil;

      for (const node of nodes) {

        const pulse =
          1 + Math.sin(time * 1.25 + node.phase) * 0.1;

        const size =
          node.size *
          pulse *
          (1 + node.energy * 0.65) *
          (supernova ? 1.35 : 1);

        ctx.globalAlpha = clamp(
          0.55 + node.depth * 0.25 + node.energy * 0.3,
          0,
          1
        );

        ctx.drawImage(
          sprites[node.color],
          node.x - size / 2,
          node.y - size / 2,
          size,
          size
        );
      }

      ctx.globalAlpha = 1;
    }

    function drawImpulses(dt) {

      for (let i = impulses.length - 1; i >= 0; i--) {

        const impulse = impulses[i];

        impulse.progress += dt * impulse.speed;

        if (impulse.progress >= 1) {

          impulse.b.energy = 1;

          impulses.splice(i, 1);
          continue;
        }

        const t = impulse.progress;

        const x =
          impulse.a.x + (impulse.b.x - impulse.a.x) * t;

        const y =
          impulse.a.y + (impulse.b.y - impulse.a.y) * t;

        ctx.globalAlpha =
          Math.sin(t * Math.PI) * 0.95;

        ctx.drawImage(
          sprites[impulse.color],
          x - 8,
          y - 8,
          16,
          16
        );
      }

      ctx.globalAlpha = 1;
    }

    function drawWaves(dt) {

      for (let i = waves.length - 1; i >= 0; i--) {

        const wave = waves[i];

        wave.age += dt;

        if (wave.age >= 1.3) {
          waves.splice(i, 1);
          continue;
        }

        const radius = wave.age * 185;

        ctx.globalAlpha =
          Math.max(0, 1 - wave.age / 1.3) * 0.35;

        ctx.strokeStyle = '#83E7FF';
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.arc(wave.x, wave.y, radius, 0, TAU);
        ctx.stroke();

        for (const node of nodes) {

          const dx = node.x - wave.x;
          const dy = node.y - wave.y;

          const distance = Math.sqrt(dx * dx + dy * dy);

          if (Math.abs(distance - radius) < 13) {
            node.energy = 1;
          }
        }
      }

      ctx.globalAlpha = 1;
    }

    function render(dt) {

      time += dt;

      ctx.clearRect(0, 0, width, height);

      for (const node of nodes) {
        updateNode(node, dt);
      }

      drawConnections(dt);
      drawNodes();
      drawImpulses(dt);
      drawWaves(dt);
    }

    function loop(timestamp) {

      animationID = 0;

      if (!canAnimate()) return;

      const targetFPS =
        eco ? 18 : mobile ? 30 : 60;

      const interval = 1000 / targetFPS;

      if (!lastFrame) {
        lastFrame = timestamp - interval;
      }

      const elapsed = timestamp - lastFrame;

      if (elapsed >= interval - 0.8) {

        const dt =
          Math.min(elapsed / 1000, 0.08);

        lastFrame = timestamp;

        render(dt);

        frameCounter++;

        if (!performanceStart) {
          performanceStart = timestamp;
        }

        const measuredTime =
          timestamp - performanceStart;

        if (measuredTime >= 2000) {

          fps = Math.round(
            frameCounter * 1000 / measuredTime
          );

          if (fps < targetFPS * 0.72) {
            slowIntervals++;
          } else {
            slowIntervals = Math.max(0, slowIntervals - 1);
          }

          if (
            slowIntervals >= 2 &&
            quality > 0.55 &&
            !eco
          ) {

            quality = Math.max(0.55, quality - 0.15);

            syncNodeCount();

            slowIntervals = 0;
          }

          frameCounter = 0;
          performanceStart = timestamp;
        }
      }

      animationID = requestAnimationFrame(loop);
    }

    window.addEventListener('resize', () => {

      clearTimeout(resizeTimer);

      resizeTimer = setTimeout(() => {
        resize();
        refresh();
      }, 180);

    }, { passive: true });

    if (mobile) {

      window.addEventListener('scroll', () => {

        if (!isDark() || disabled) return;

        if (!scrolling) {
          scrolling = true;
          stop();
        }

        clearTimeout(scrollTimer);

        scrollTimer = setTimeout(() => {

          scrolling = false;
          refresh();

        }, 180);

      }, { passive: true });

    } else {

      window.addEventListener('pointermove', event => {

        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.active = true;

      }, { passive: true });

      document.documentElement.addEventListener(
        'pointerleave',
        () => {
          pointer.active = false;
        }
      );
    }

    window.addEventListener('pointerdown', event => {

      if (!canAnimate() || eco) return;

      if (waves.length >= 3) {
        waves.shift();
      }

      waves.push({
        x: event.clientX,
        y: event.clientY,
        age: 0
      });

    }, { passive: true });

    document.addEventListener('themeChanged', refresh);

    document.addEventListener('visibilitychange', refresh);

    window.addEventListener('pagehide', stop);

    window.addEventListener('pageshow', refresh);

    reducedMotion.addEventListener?.('change', refresh);

    const modal = document.getElementById('achievementModal');

    if (modal) {

      const observer = new MutationObserver(refresh);

      observer.observe(modal, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    window.synapse = {

      setMode(mode) {

        if (!['auto', 'eco', 'off'].includes(mode)) {
          return;
        }

        disabled = mode === 'off';
        eco = mode === 'eco';

        quality = 1;
        slowIntervals = 0;

        saveSettings();
        resize();
        refresh();
      },

      supernova() {

        if (
          reducedMotion.matches ||
          !isDark() ||
          disabled
        ) return;

        supernovaUntil = performance.now() + 10000;

        for (const node of nodes) {
          node.energy = 1;
        }

        waves.push({
          x: width / 2,
          y: height / 2,
          age: 0
        });
      },

      stats() {

        return {
          fps: canAnimate() ? fps : 0,
          nodes: nodes.length,
          impulses: impulses.length,
          quality: Math.round(quality * 100),
          mobile,
          mode: disabled ? 'off' : eco ? 'eco' : 'auto',
          active: canAnimate()
        };
      }
    };

    resize();
    refresh();

    console.info(
      '%c SYNAPSE 2.0 // Neural engine online ',
      'color:#77eeff;background:#090518;padding:8px;'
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
