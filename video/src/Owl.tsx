import React from 'react';
import { OWL_HEAD, OWL_PALETTE, OWL_RIM_COLOR } from '../../src/ui/owl';

/**
 * La chouette de l'extension, lue dans src/ui/owl.ts (jamais recopiée), avec
 * les pièces animables du site (site/src/home.mjs, owlSvg) : pupilles, paupières, ailes.
 * Tout se déplace par cases entières, comme sur le site.
 */
type Props = {
  /** Taille d'une case en pixels. */
  cell: number;
  blink?: boolean;
  /** Regard, en cases : -1, 0 ou 1 sur chaque axe. */
  look?: readonly [number, number];
  /** 0 = ailes repliées, 1 et 2 = les deux poses du battement. */
  wings?: 0 | 1 | 2;
  style?: React.CSSProperties;
};

const W = OWL_HEAD[0]?.length ?? 14;
const H = OWL_HEAD.length;
const at = (x: number, y: number): string => OWL_HEAD[y]?.[x] ?? '.';
const filled = (x: number, y: number): boolean => at(x, y) !== '.';
const pal = (c: string): string => OWL_PALETTE[c] ?? OWL_RIM_COLOR;

type Cell = { x: number; y: number; w?: number; h?: number; fill: string };

const RIM: Cell[] = [];
const BODY: Cell[] = [];
const PUPILS: Array<{ x: number; y: number }> = [];
for (let y = -1; y <= H; y += 1) {
  for (let x = -1; x <= W; x += 1) {
    const c = at(x, y);
    if (c === '.') {
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) RIM.push({ x, y, fill: OWL_RIM_COLOR });
    } else if (c === 'p') {
      PUPILS.push({ x, y });
      BODY.push({ x, y, fill: pal('w') });
    } else BODY.push({ x, y, fill: pal(c) });
  }
}

/** Ailes du site : deux poses, symétriques autour du corps. */
const wing = (cells: Array<[number, number, number, number, string]>): Cell[] =>
  cells.flatMap(([x, y, w, h, fill]) => [
    { x, y, w, h, fill },
    { x: W - x - w, y, w, h, fill },
  ]);
const WINGS: Record<1 | 2, Cell[]> = {
  1: wing([[-2, 4, 3, 4, pal('b')], [-4, 2, 3, 3, pal('b')], [-6, 0, 3, 3, OWL_RIM_COLOR]]),
  2: wing([[-2, 6, 3, 4, pal('b')], [-4, 8, 3, 3, pal('b')], [-6, 10, 3, 2, OWL_RIM_COLOR]]),
};

const R: React.FC<Cell> = ({ x, y, w = 1, h = 1, fill }) => (
  // 0,02 de débord : sans lui, l'anticrénelage laisse un fil entre deux cases.
  <rect x={x} y={y} width={w + 0.02} height={h + 0.02} fill={fill} />
);

export const Owl: React.FC<Props> = ({ cell, blink = false, look = [0, 0], wings = 0, style }) => (
  <svg
    width={(W + 2) * cell}
    height={(H + 2) * cell}
    viewBox={`-1 -1 ${W + 2} ${H + 2}`}
    shapeRendering="crispEdges"
    style={{ overflow: 'visible', display: 'block', ...style }}
  >
    {wings ? WINGS[wings].map((c, i) => <R key={`w${i}`} {...c} />) : null}
    {RIM.map((c, i) => <R key={`r${i}`} {...c} />)}
    {BODY.map((c, i) => <R key={`b${i}`} {...c} />)}
    {blink
      ? PUPILS.map(({ x, y }) => (
          <g key={`l${x}`}>
            <R x={x - 1} y={y - 1} w={3} h={3} fill={pal('f')} />
            <R x={x - 1} y={y} w={3} h={1} fill={pal('o')} />
          </g>
        ))
      : PUPILS.map(({ x, y }) => <R key={`p${x}`} x={x + look[0]} y={y + look[1]} fill={pal('p')} />)}
  </svg>
);

export const OWL_CELLS = { w: W + 2, h: H + 2 } as const;
