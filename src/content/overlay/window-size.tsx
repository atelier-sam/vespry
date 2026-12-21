/**
 * Taille de la fenêtre Vespry : une taille de départ mesurée, puis celle que la
 * personne choisit en tirant un bord ou un coin (demande de Samuel, 21/12/2026 :
 * « redimensionnable comme on a envie, mais par défaut pas trop imposante »).
 *
 * La fenêtre reste centrée : tirer un bord de 10 px l'élargit de 20, le bord
 * suit donc le pointeur. La taille choisie est gardée telle quelle et bornée à
 * l'affichage : un passage sur un petit écran ne l'écrase pas.
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export interface WindowSize { width: number; height: number }

export const WINDOW_SIZE_KEY = 'vespry.windowSize';
export const DEFAULT_SIZE: WindowSize = { width: 1160, height: 780 };
export const MIN_SIZE: WindowSize = { width: 940, height: 560 };
/** Marge gardée autour : on voit Discord derrière, et de quoi attraper le bord. */
const MARGIN = 24;
/** Pas des flèches du clavier sur la poignée. */
const KEY_STEP = 40;

/** Borne une taille : jamais plus grande que l'écran, jamais trop petite pour être lisible. */
export function clampSize(size: WindowSize, viewport: WindowSize): WindowSize {
  const fit = (v: number, min: number, room: number): number =>
    Math.round(Math.min(Math.max(v, min), Math.max(room - 2 * MARGIN, 320)));
  return {
    width: fit(size.width, MIN_SIZE.width, viewport.width),
    height: fit(size.height, MIN_SIZE.height, viewport.height),
  };
}

/** Lit une taille enregistrée ; tout ce qui n'en est pas une est ignoré. */
export function parseSize(raw: unknown): WindowSize | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { width, height } = raw as Record<string, unknown>;
  return typeof width === 'number' && typeof height === 'number'
    && Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
    ? { width, height } : null;
}

const viewportSize = (): WindowSize => ({ width: window.innerWidth, height: window.innerHeight });

/** Bords et coins : sens du mouvement qui agrandit, sur chaque axe. */
const HANDLES = [
  ['n', 0, -1], ['s', 0, 1], ['e', 1, 0], ['w', -1, 0],
  ['ne', 1, -1], ['nw', -1, -1], ['sw', -1, 1], ['se', 1, 1],
] as const;

export function useWindowSize(): { size: WindowSize; handles: JSX.Element } {
  const [chosen, setChosen] = useState<WindowSize>(DEFAULT_SIZE);
  const [viewport, setViewport] = useState(viewportSize);

  useEffect(() => {
    void chrome.storage.local.get(WINDOW_SIZE_KEY)
      .then((r) => { const s = parseSize(r[WINDOW_SIZE_KEY]); if (s) setChosen(s); })
      .catch(() => { /* stockage indisponible : taille de départ */ });
    const onResize = (): void => setViewport(viewportSize());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const size = clampSize(chosen, viewport);

  function keep(next: WindowSize): void {
    setChosen(next);
    void chrome.storage.local.set({ [WINDOW_SIZE_KEY]: next }).catch(() => {});
  }

  function drag(e: PointerEvent, sx: number, sy: number): void {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    handle.setPointerCapture(e.pointerId);
    const from = { x: e.clientX, y: e.clientY, ...size };
    let last: WindowSize | null = null;
    const move = (m: PointerEvent): void => {
      last = clampSize({
        width: from.width + 2 * sx * (m.clientX - from.x),
        height: from.height + 2 * sy * (m.clientY - from.y),
      }, viewportSize());
      setChosen(last);
    };
    const end = (): void => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      if (last) keep(last);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function onKey(e: KeyboardEvent): void {
    const step = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const [dx = 0, dy = 0] = step;
    keep(clampSize({ width: size.width + dx * KEY_STEP, height: size.height + dy * KEY_STEP }, viewport));
  }

  const handles = (
    <>
      {HANDLES.map(([name, sx, sy]) => (
        <div
          key={name}
          class={`v-rz v-rz-${name}`}
          onPointerDown={(e) => drag(e, sx, sy)}
          onDblClick={() => keep(DEFAULT_SIZE)}
          // La souris a huit prises ; le clavier, une seule : le coin.
          {...(name === 'se'
            ? { tabIndex: 0, role: 'separator', 'aria-label': `${size.width} × ${size.height}`, onKeyDown: onKey }
            : { 'aria-hidden': true })}
        />
      ))}
    </>
  );
  return { size, handles };
}
