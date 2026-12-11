(() => {
  "use strict";

  /*
   * Build 11A1 · sound, celebration and atmosphere
   * ----------------------------------------------
   * Everything here is decoration. Gameplay, validation, timers and sync never
   * wait for or depend on anything in this file, and every entry point is
   * wrapped so a failure can only ever lose an effect.
   *
   * Sounds are synthesised with the Web Audio API, so there are no audio files
   * to download or cache.
   */

  const SOUND_KEY = "charterhouseFreeze.v2.sound";
  const reducedMotion = () =>
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  // ------------------------------------------------------------------
  // Sound
  // ------------------------------------------------------------------
  let audioContext = null;
  let masterGain = null;
  let muted = false;

  try {
    muted = window.localStorage.getItem(SOUND_KEY) === "off";
  } catch {
    muted = false;
  }

  function context() {
    if (muted) return null;

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;

    if (!audioContext) {
      audioContext = new AudioCtor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = 0.5;
      masterGain.connect(audioContext.destination);
    }

    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {});
    }

    return audioContext;
  }

  function tone(ctx, options) {
    const start = ctx.currentTime + (options.at || 0);
    const duration = options.duration || 0.3;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = options.type || "sine";
    oscillator.frequency.setValueAtTime(options.from, start);

    if (options.to) {
      oscillator.frequency.exponentialRampToValueAtTime(
        options.to,
        start + duration
      );
    }

    const peak = options.volume ?? 0.22;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain);
    gain.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  function noise(ctx, options) {
    const start = ctx.currentTime + (options.at || 0);
    const duration = options.duration || 0.25;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    }

    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    source.buffer = buffer;
    filter.type = options.filter || "highpass";
    filter.frequency.value = options.frequency || 2400;
    gain.gain.setValueAtTime(options.volume ?? 0.25, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start(start);
  }

  const sounds = {
    // Ice cracking apart, then a rising chime as the seal is recovered.
    solve(ctx) {
      noise(ctx, { duration: 0.32, frequency: 2600, volume: 0.3 });
      noise(ctx, { at: 0.07, duration: 0.18, frequency: 4200, volume: 0.2 });
      noise(ctx, { at: 0.16, duration: 0.22, frequency: 1800, volume: 0.16 });
      [784, 988, 1175, 1568].forEach((frequency, index) => {
        tone(ctx, {
          at: 0.42 + index * 0.11,
          from: frequency,
          duration: 0.55,
          type: "triangle",
          volume: 0.2
        });
      });
    },

    // Short low buzz for a wrong answer.
    wrong(ctx) {
      tone(ctx, { from: 196, to: 120, duration: 0.3, type: "square", volume: 0.1 });
      tone(ctx, { at: 0.12, from: 150, to: 95, duration: 0.3, type: "square", volume: 0.09 });
    },

    // Soft tick when opening a challenge or placing something.
    tick(ctx) {
      tone(ctx, { from: 880, duration: 0.07, type: "triangle", volume: 0.09 });
    },

    // Seal landing in the tray.
    land(ctx) {
      tone(ctx, { from: 1319, duration: 0.35, type: "sine", volume: 0.18 });
      tone(ctx, { at: 0.05, from: 1976, duration: 0.4, type: "sine", volume: 0.1 });
    },

    // Five route seals lighting up, the wheel turning, then the vault opening.
    vault(ctx) {
      [523, 587, 659, 784, 880].forEach((frequency, index) => {
        tone(ctx, {
          at: 0.28 + index * 0.33,
          from: frequency,
          duration: 0.28,
          type: "triangle",
          volume: 0.16
        });
      });
      tone(ctx, { at: 2.05, from: 70, to: 46, duration: 0.8, type: "sawtooth", volume: 0.14 });
      noise(ctx, { at: 2.05, duration: 0.7, filter: "lowpass", frequency: 600, volume: 0.2 });
      [523, 659, 784, 1047].forEach(frequency => {
        tone(ctx, { at: 2.9, from: frequency, duration: 1.6, type: "triangle", volume: 0.11 });
      });
    },

    // Short fanfare on the victory screen.
    victory(ctx) {
      const notes = [
        [523, 0], [659, 0.14], [784, 0.28], [1047, 0.42],
        [784, 0.62], [1047, 0.76], [1319, 0.9]
      ];
      notes.forEach(([frequency, at]) => {
        tone(ctx, { at, from: frequency, duration: 0.5, type: "triangle", volume: 0.17 });
      });
      [523, 659, 784].forEach(frequency => {
        tone(ctx, { at: 1.1, from: frequency, duration: 1.8, type: "sine", volume: 0.1 });
      });
    }
  };

  function play(name) {
    try {
      const ctx = context();
      if (!ctx || !sounds[name]) return;
      sounds[name](ctx);
    } catch (error) {
      console.warn("Sound effect failed:", error);
    }
  }

  function renderSoundToggle() {
    const button = document.getElementById("soundToggle");
    const label = document.getElementById("soundToggleLabel");
    if (!button) return;

    button.setAttribute("aria-pressed", String(!muted));
    button.classList.toggle("is-muted", muted);
    if (label) label.textContent = muted ? "Sound off" : "Sound on";
  }

  function setMuted(value) {
    muted = Boolean(value);

    try {
      window.localStorage.setItem(SOUND_KEY, muted ? "off" : "on");
    } catch {
      // The choice still applies for this page load.
    }

    renderSoundToggle();
    if (!muted) play("tick");
  }

  // ------------------------------------------------------------------
  // Coordinate helper
  // ------------------------------------------------------------------
  // The page may be scaled for large monitors. This measures how reported
  // rectangle pixels relate to CSS pixels so flying elements land correctly
  // whatever scale or browser version is in use.
  function rectScale() {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;left:200px;top:0;width:200px;height:1px;visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();

    const scale = rect.width / 200;
    return Number.isFinite(scale) && scale > 0 ? scale : 1;
  }

  // ------------------------------------------------------------------
  // Solve celebration
  // ------------------------------------------------------------------
  function shatter(tile) {
    const layer = document.createElement("span");
    layer.className = "fx-shatter";
    layer.setAttribute("aria-hidden", "true");

    for (let index = 0; index < 14; index += 1) {
      const shard = document.createElement("i");
      const angle = (Math.PI * 2 * index) / 14 + (Math.random() - 0.5) * 0.5;
      const distance = 70 + Math.random() * 110;

      shard.style.setProperty("--dx", `${Math.cos(angle) * distance}px`);
      shard.style.setProperty("--dy", `${Math.sin(angle) * distance}px`);
      shard.style.setProperty("--rot", `${(Math.random() - 0.5) * 520}deg`);
      shard.style.setProperty("--size", `${14 + Math.random() * 26}px`);
      shard.style.left = `${32 + Math.random() * 36}%`;
      shard.style.top = `${30 + Math.random() * 40}%`;
      shard.style.animationDelay = `${Math.random() * 90}ms`;
      layer.appendChild(shard);
    }

    tile.appendChild(layer);
    window.setTimeout(() => layer.remove(), 1400);
  }

  function flySeal(tile, slot, iconNode) {
    const scale = rectScale();
    const from = tile.getBoundingClientRect();
    const to = slot.getBoundingClientRect();

    if (!from.width || !to.width) {
      slot.classList.remove("is-arriving");
      return;
    }

    const size = 64;
    const startX = (from.left + from.width / 2) / scale - size / 2;
    const startY = (from.top + from.height / 2) / scale - size / 2;
    const endX = (to.left + to.width / 2) / scale - size / 2;
    const endY = (to.top + to.height / 2) / scale - size / 2;

    const coin = document.createElement("div");
    coin.className = "fx-fly-seal";
    coin.setAttribute("aria-hidden", "true");
    coin.style.left = `${startX}px`;
    coin.style.top = `${startY}px`;
    if (iconNode) coin.appendChild(iconNode);
    document.body.appendChild(coin);

    const animation = coin.animate(
      [
        { transform: "translate(0,0) scale(.2)", opacity: 0 },
        { transform: "translate(0,-26px) scale(1.5)", opacity: 1, offset: 0.28 },
        { transform: "translate(0,-26px) scale(1.5)", opacity: 1, offset: 0.45 },
        {
          transform: `translate(${endX - startX}px, ${endY - startY}px) scale(.62)`,
          opacity: 1
        }
      ],
      { duration: 1150, easing: "cubic-bezier(.5,0,.2,1)", fill: "forwards" }
    );

    animation.onfinish = () => {
      coin.remove();
      slot.classList.remove("is-arriving");
      slot.classList.add("is-new");
      play("land");
      window.setTimeout(() => slot.classList.remove("is-new"), 1300);
    };
  }

  function celebrateSolve(options = {}) {
    const { tile, slot, iconNode } = options;

    try {
      play("solve");

      if (!tile || reducedMotion()) {
        slot?.classList.add("is-new");
        window.setTimeout(() => slot?.classList.remove("is-new"), 1300);
        return;
      }

      // The board is still being shown when this is called, so wait a moment
      // for layout before measuring anything.
      window.setTimeout(() => {
        shatter(tile);
        document.getElementById("freezeBoard")?.classList.add("fx-flash");
        window.setTimeout(() => {
          document.getElementById("freezeBoard")?.classList.remove("fx-flash");
        }, 700);
      }, 60);

      if (slot) {
        slot.classList.add("is-arriving");
        window.setTimeout(() => {
          try {
            flySeal(tile, slot, iconNode);
          } catch (error) {
            slot.classList.remove("is-arriving");
          }
        }, 420);

        // Safety net: never leave a recovered seal dimmed.
        window.setTimeout(() => slot.classList.remove("is-arriving"), 2600);
      }
    } catch (error) {
      console.warn("Celebration effect failed:", error);
    }
  }

  function wrong(target) {
    play("wrong");

    const element = target || document.querySelector(".challenge-answer-panel");
    if (!element || reducedMotion()) return;

    element.classList.remove("fx-shake");
    void element.offsetWidth;
    element.classList.add("fx-shake");
    window.setTimeout(() => element.classList.remove("fx-shake"), 600);
  }

  // ------------------------------------------------------------------
  // Particle canvas (snow and confetti)
  // ------------------------------------------------------------------
  function createCanvas(className, host) {
    const canvas = document.createElement("canvas");
    canvas.className = className;
    canvas.setAttribute("aria-hidden", "true");
    (host || document.body).appendChild(canvas);
    return canvas;
  }

  function fitCanvas(canvas) {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    return { width, height };
  }

  // Snow -------------------------------------------------------------
  let snowCanvas = null;
  let snowFrame = null;
  let snowFlakes = [];

  function startSnow(host) {
    if (snowCanvas || reducedMotion() || !host) return;

    snowCanvas = createCanvas("fx-snow", host);
    const ctx = snowCanvas.getContext("2d");

    snowFlakes = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      y: Math.random(),
      radius: 0.8 + Math.random() * 2.6,
      speed: 0.035 + Math.random() * 0.075,
      drift: (Math.random() - 0.5) * 0.02,
      phase: Math.random() * Math.PI * 2
    }));

    let previous = performance.now();

    const step = now => {
      if (!snowCanvas) return;

      const delta = Math.min(0.05, (now - previous) / 1000);
      previous = now;

      const { width, height } = fitCanvas(snowCanvas);
      ctx.clearRect(0, 0, width, height);

      snowFlakes.forEach(flake => {
        flake.y += flake.speed * delta;
        flake.x += (flake.drift + Math.sin(now / 1400 + flake.phase) * 0.012) * delta;

        if (flake.y > 1.02) {
          flake.y = -0.02;
          flake.x = Math.random();
        }

        if (flake.x > 1.02) flake.x = -0.02;
        if (flake.x < -0.02) flake.x = 1.02;

        ctx.globalAlpha = 0.35 + (flake.radius / 3.4) * 0.55;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(flake.x * width, flake.y * height, flake.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      snowFrame = window.requestAnimationFrame(step);
    };

    snowFrame = window.requestAnimationFrame(step);
  }

  function stopSnow() {
    if (snowFrame) window.cancelAnimationFrame(snowFrame);
    snowFrame = null;
    snowCanvas?.remove();
    snowCanvas = null;
    snowFlakes = [];
  }

  // Confetti ---------------------------------------------------------
  function confetti(durationMs = 4200) {
    if (reducedMotion()) return;

    const canvas = createCanvas("fx-confetti");
    const ctx = canvas.getContext("2d");
    const colours = ["#d393a0", "#092140", "#f7f4ee", "#c9a45a", "#7fb0c9", "#ffffff"];
    const { width, height } = fitCanvas(canvas);

    const pieces = Array.from({ length: 190 }, (_, index) => {
      const fromLeft = index % 2 === 0;
      const angle = fromLeft
        ? -Math.PI / 2 + 0.25 + Math.random() * 0.75
        : -Math.PI / 2 - 0.25 - Math.random() * 0.75;
      const speed = height * (0.75 + Math.random() * 0.85);

      return {
        x: fromLeft ? width * 0.04 : width * 0.96,
        y: height * 0.98,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        width: 6 + Math.random() * 8,
        height: 9 + Math.random() * 10,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 12,
        colour: colours[index % colours.length]
      };
    });

    const started = performance.now();
    let previous = started;

    const step = now => {
      const delta = Math.min(0.05, (now - previous) / 1000);
      previous = now;

      const size = fitCanvas(canvas);
      const elapsed = now - started;
      ctx.clearRect(0, 0, size.width, size.height);
      ctx.globalAlpha = Math.max(0, Math.min(1, (durationMs - elapsed) / 900));

      pieces.forEach(piece => {
        piece.vy += size.height * 1.15 * delta;
        piece.vx *= 1 - 0.6 * delta;
        piece.x += piece.vx * delta;
        piece.y += piece.vy * delta;
        piece.rotation += piece.spin * delta;

        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.rotation);
        ctx.fillStyle = piece.colour;
        ctx.fillRect(-piece.width / 2, -piece.height / 2, piece.width, piece.height);
        ctx.restore();
      });

      if (elapsed < durationMs) {
        window.requestAnimationFrame(step);
      } else {
        canvas.remove();
      }
    };

    window.requestAnimationFrame(step);
  }

  // ------------------------------------------------------------------
  // Victory and vault
  // ------------------------------------------------------------------
  function victory() {
    try {
      const screen = document.getElementById("screenVictory");
      screen?.classList.remove("fx-thaw");
      void screen?.offsetWidth;
      screen?.classList.add("fx-thaw");

      play("victory");
      confetti();
    } catch (error) {
      console.warn("Victory effect failed:", error);
    }
  }

  function vaultUnlock() {
    play("vault");
  }

  // ------------------------------------------------------------------
  // The snow leopard
  // ------------------------------------------------------------------
  const leopardLines = Object.freeze({
    0: [
      "I did not freeze the school. I was asleep.",
      "Eight seals are missing. Do not look at me."
    ],
    1: [
      "One seal. That was luck.",
      "One seal. I am not worried."
    ],
    2: [
      "Two seals. Still not worried.",
      "Two. I have seen better. Probably."
    ],
    3: [
      "Three seals. Please slow down.",
      "Three. This is getting awkward for me."
    ],
    4: [
      "Halfway. I may need a lawyer.",
      "Four seals. The ice is getting nervous."
    ],
    5: [
      "Five. You are annoyingly good at this.",
      "Five seals. I would like to change my story."
    ],
    6: [
      "Six seals. Fine. You are clever.",
      "Six. I am starting to pack my bag."
    ],
    7: [
      "One seal left. I was never here.",
      "Seven. Just one more. No pressure."
    ],
    8: [
      "All eight seals. The vault is open. Go!",
      "Eight of eight. The vault is waiting."
    ]
  });

  function leopardLine(completedCount, finished) {
    if (finished) return "Heating restored. I still deny everything.";

    const count = Math.max(0, Math.min(8, Math.floor(Number(completedCount) || 0)));
    const options = leopardLines[count] || leopardLines[0];
    return options[Math.floor(Math.random() * options.length)];
  }

  function leopardReact() {
    const card = document.getElementById("leopardCard");
    if (!card) return;

    card.classList.remove("is-talking");
    void card.offsetWidth;
    card.classList.add("is-talking");
  }

  // ------------------------------------------------------------------
  // Start-screen snow follows the screen's visibility automatically.
  // ------------------------------------------------------------------
  function watchStartScreen() {
    const startScreen = document.getElementById("screenStart");
    if (!startScreen) return;

    const update = () => {
      if (startScreen.hidden) {
        stopSnow();
      } else {
        startSnow(startScreen.querySelector(".hero") || startScreen);
      }
    };

    new MutationObserver(update).observe(startScreen, {
      attributes: true,
      attributeFilter: ["hidden"]
    });

    update();
  }

  function initialise() {
    renderSoundToggle();

    document.getElementById("soundToggle")?.addEventListener("click", () => {
      setMuted(!muted);
    });

    watchStartScreen();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialise);
  } else {
    initialise();
  }

  window.FREEZE_FX = Object.freeze({
    play,
    wrong,
    celebrateSolve,
    victory,
    vaultUnlock,
    confetti,
    leopardLine,
    leopardReact,
    isMuted: () => muted,
    setMuted
  });
})();
