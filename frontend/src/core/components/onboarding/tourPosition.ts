import type { StepType } from '@reactour/tour';

type PositionFn = Extract<StepType['position'], (...args: never[]) => unknown>;

const GAP = 10;
const EDGE = 8;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

// MUC: Reactour refuses 'bottom' when the popover is wider than the room right of the target's
// left edge and falls back to a side that runs off the top of the window (top bar buttons).
// These place the popover themselves and keep it inside the window.
export const belowTarget: PositionFn = (p) => [
  clamp(p.left, EDGE, p.windowWidth - p.width - EDGE),
  clamp(p.bottom + GAP, EDGE, p.windowHeight - p.height - EDGE),
];

export const leftOfTarget: PositionFn = (p) => [
  Math.max(EDGE, p.left - p.width - GAP),
  clamp(p.top, EDGE, p.windowHeight - p.height - EDGE),
];
