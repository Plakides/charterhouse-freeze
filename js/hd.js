(() => {
  "use strict";

  /*
   * Build 11A1 · large-monitor scaling
   * ----------------------------------
   * The game shell was laid out for laptop-sized viewports. On large monitors
   * (1920×1080 and above) the whole interface is scaled up uniformly so text
   * and puzzles fill the screen. Smaller viewports are left exactly as before.
   */
  const BASE_WIDTH = 1440;
  const BASE_HEIGHT = 740;
  const MIN_WIDTH = 1600;
  const MIN_HEIGHT = 850;

  const root = document.documentElement;

  function apply() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const large = width >= MIN_WIDTH && height >= MIN_HEIGHT;
    const zoom = large
      ? Math.max(1, Math.min(width / BASE_WIDTH, height / BASE_HEIGHT, 2.4))
      : 1;

    root.classList.toggle("is-hd", zoom > 1);
    root.style.setProperty("--hd-zoom", String(Math.round(zoom * 1000) / 1000));
    root.style.setProperty("--vh100", `${height / zoom}px`);
    root.style.setProperty("--vw100", `${width / zoom}px`);
  }

  apply();
  window.addEventListener("resize", apply);

  window.FREEZE_HD = Object.freeze({
    refresh: apply,
    zoom: () => Number(root.style.getPropertyValue("--hd-zoom")) || 1
  });
})();
