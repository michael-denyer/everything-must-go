// tests/properties.test.ts
import * as fc from 'fast-check';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_DT } from '../src/config';
import { generateCosmos } from '../src/core/cosmosGen';
import { evalCycle, type Phase } from '../src/core/cycle';
import { frameDt } from '../src/core/frameDt';
import { hslToRgb } from '../src/core/palette';
import { BURST, STRETCH_START, stretchFactor } from '../src/core/tidal';

const RUNS = { numRuns: 300 };
// fc.double draws by bit pattern and piles up near zero and the bounds, so
// spread values evenly across a range instead.
const between = (min: number, max: number) =>
  fc.integer({ min: 0, max: 1_000_000 }).map((n) => min + ((max - min) * n) / 1_000_000);
const unit = between(0, 1);
const PHASES: Phase[] = ['serene', 'decay', 'carnage', 'darkness', 'rebirth'];

describe('hslToRgb', () => {
  it('agrees with three.js Color.setHSL for any hue', async () => {
    await fc.assert(
      fc.property(between(-1080, 1080), unit, unit, (h, s, l) => {
        const ref = new Color().setHSL((h / 360) % 1, s, l);
        const [r, g, b] = hslToRgb(h, s, l);
        expect(r).toBeCloseTo(ref.r, 9);
        expect(g).toBeCloseTo(ref.g, 9);
        expect(b).toBeCloseTo(ref.b, 9);
      }),
      RUNS,
    );
  });
});

describe('evalCycle over generated cosmoses', () => {
  const seedAndTimes = fc.tuple(
    fc.integer({ min: 0, max: 2 ** 32 - 1 }),
    between(-0.2, 1.2),
    between(-0.2, 1.2),
  );

  it('never moves backwards as time advances', async () => {
    await fc.assert(
      fc.property(seedAndTimes, ([seed, a, b]) => {
        const spec = generateCosmos(seed);
        const early = evalCycle(spec, Math.min(a, b) * spec.cycleSeconds);
        const late = evalCycle(spec, Math.max(a, b) * spec.cycleSeconds);
        expect(late.progress).toBeGreaterThanOrEqual(early.progress);
        expect(PHASES.indexOf(late.phase)).toBeGreaterThanOrEqual(PHASES.indexOf(early.phase));
        expect(late.holeR).toBeGreaterThanOrEqual(early.holeR);
        expect(late.gm).toBeGreaterThanOrEqual(early.gm);
        expect(late.drag).toBeGreaterThanOrEqual(early.drag);
        expect(late.starPlunge).toBeGreaterThanOrEqual(early.starPlunge);
        expect(late.camDist).toBeGreaterThanOrEqual(early.camDist);
        expect(late.fade).toBeLessThanOrEqual(early.fade);
        if (early.rogueMerged) expect(late.rogueMerged).toBe(true);
      }),
      RUNS,
    );
  });

  it('keeps every output finite and every blend factor in [0, 1]', async () => {
    await fc.assert(
      fc.property(seedAndTimes, ([seed, a]) => {
        const spec = generateCosmos(seed);
        const c = evalCycle(spec, a * spec.cycleSeconds);
        for (const v of [c.progress, c.holeR, c.gm, c.drag, c.camDist]) {
          expect(Number.isFinite(v)).toBe(true);
        }
        for (const v of [c.progress, c.starPlunge, c.fade, c.flash]) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
        expect(c.rogueActive && c.rogueMerged).toBe(false);
      }),
      RUNS,
    );
  });
});

describe('stretchFactor', () => {
  const radius = between(0, 10);
  const holeR = between(0.01, 2);

  it('stays in [0, 1] and never falls as a body moves inward', async () => {
    await fc.assert(
      fc.property(radius, radius, holeR, (a, b, h) => {
        const inner = stretchFactor(Math.min(a, b), h);
        const outer = stretchFactor(Math.max(a, b), h);
        expect(inner).toBeGreaterThanOrEqual(outer);
        expect(outer).toBeGreaterThanOrEqual(0);
        expect(inner).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });

  it('depends only on distance measured in hole radii', async () => {
    await fc.assert(
      fc.property(
        between(BURST - 1, STRETCH_START + 1),
        holeR,
        between(0.1, 10),
        (rInHoles, h, k) => {
          expect(stretchFactor(rInHoles * h * k, h * k)).toBeCloseTo(stretchFactor(rInHoles * h, h), 9);
        },
      ),
      RUNS,
    );
  });
});

describe('frameDt', () => {
  it('returns a positive step no longer than MAX_DT for any raw delta', async () => {
    await fc.assert(
      fc.property(fc.double(), (raw) => {
        const dt = frameDt(raw);
        expect(dt).toBeGreaterThan(0);
        expect(dt).toBeLessThanOrEqual(MAX_DT);
      }),
      RUNS,
    );
  });
});
