// The canvas can live in the document or in a scrolling Twenty panel.
function canvasScrollParent(grid: HTMLElement) {
  for (let node = grid.parentElement; node && node !== document.body; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight && /^(auto|scroll|overlay)$/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}

export function canvasEdgeSpeed(y: number, top: number, bottom: number) {
  const edge = Math.min(80, (bottom - top) / 4);
  if (edge <= 0) return 0;
  const distance = Math.min(y - top, bottom - y);
  if (distance >= edge) return 0;
  const speed = 80 + 800 * Math.min(1, 1 - distance / edge) ** 2;
  return y < (top + bottom) / 2 ? -speed : speed;
}

export function startCanvasScroll(grid: HTMLElement, anchor: HTMLElement, handle: HTMLElement,
  pointer: { y: number; scrollLimit?: number }, refresh: () => void) {
  const parent = canvasScrollParent(grid);
  const scroller = parent ?? window;
  let previousTop = grid.getBoundingClientRect().top;
  let lastTime = 0, lastFocus = -Infinity, frame = 0;
  let restoringFocus = false;
  function restoreFocus() {
    if (restoringFocus && document.activeElement === anchor) handle.focus({ preventScroll: true });
    restoringFocus = false;
  }
  function tick(time: number) {
    const rect = grid.getBoundingClientRect();
    // WebKit scrolls focused elements on a later frame.
    if (rect.top !== previousTop || time - lastFocus > 120) restoreFocus();
    if (rect.top !== previousTop) {
      previousTop = rect.top;
      refresh();
    }
    const bounds = parent?.getBoundingClientRect();
    const top = Math.max(0, bounds?.top ?? 0);
    const bottom = Math.min(window.innerHeight, bounds?.bottom ?? window.innerHeight);
    const speed = canvasEdgeSpeed(pointer.y, top, bottom);
    const elapsed = Math.min(time - lastTime, 40);
    lastTime = time;
    const canScroll = speed < 0 ? rect.top < top : speed > 0 && rect.bottom > bottom;
    if (canScroll && Math.sign(speed) !== pointer.scrollLimit) {
      if (typeof scroller.scrollBy === 'function') {
        scroller.scrollBy({ top: Math.sign(speed) * Math.ceil(Math.abs(speed) * elapsed / 1000), behavior: 'instant' });
      } else if (time - lastFocus >= 480) {
        // Twenty mirrors scrollTop read-only. Focus a point just beyond the
        // visible rows, then restore keyboard control without scrolling back.
        const target = speed < 0 ? top - 24 : bottom + 24;
        anchor.style.top = Math.max(0, Math.min(rect.height - 1, target - rect.top)) + 'px';
        anchor.focus();
        restoringFocus = true;
        lastFocus = time;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    if (Number.isFinite(lastFocus)) anchor.style.top = '0px';
    restoreFocus();
  };
}
