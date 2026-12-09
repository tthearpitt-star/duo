// Browsers only allow full screen from a tap. iPhone Safari has no support:
// there, "Add to Home Screen" gives the same full-screen app (see the manifest).
export function enterFullscreen() {
  if (document.fullscreenElement || !matchMedia('(pointer: coarse)').matches) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}
export function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
}
