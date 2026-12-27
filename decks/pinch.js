themeSlides(() => {
  const page = document.body;
  let zoom = { scale: 1, x: 0, y: 0 };
  let start = 1;
  const show = (scale, x, y) => {
    const inside = (value, size) => Math.min(0, Math.max(size * (1 - scale), value));
    zoom = { scale, x: inside(x, innerWidth), y: inside(y, innerHeight) };
    page.style.scale = scale === 1 ? "" : scale;
    page.style.translate = scale === 1 ? "" : `${zoom.x}px ${zoom.y}px`;
  };
  const pinch = (event) => {
    if (!document.fullscreenElement || navigator.maxTouchPoints) return;
    event.preventDefault();
    if (event.type === "gesturestart") start = zoom.scale;
    if (event.type !== "gesturechange") return;
    const scale = Math.min(4, Math.max(1, start * event.scale));
    const { clientX: x, clientY: y } = event;
    const ratio = scale / zoom.scale;
    show(scale, x - (x - zoom.x) * ratio, y - (y - zoom.y) * ratio);
  };
  for (const type of ["gesturestart", "gesturechange", "gestureend"]) addEventListener(type, pinch, { passive: false });
  addEventListener("wheel", (event) => {
    if (zoom.scale === 1) return;
    event.preventDefault();
    show(zoom.scale, zoom.x - event.deltaX, zoom.y - event.deltaY);
  }, { passive: false });
  document.addEventListener("fullscreenchange", () => show(1, 0, 0));
});
