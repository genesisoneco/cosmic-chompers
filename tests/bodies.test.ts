import { describe, expect, it } from 'vitest';
import { BODIES, HOST_STARS, getBody } from '../src/data/bodies';

const HEX = /^#[0-9a-f]{6}$/i;

describe('bodies', () => {
  it('has unique ids', () => {
    const ids = [...BODIES.map((b) => b.id), ...HOST_STARS.map((h) => h.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('covers every category', () => {
    const cats = new Set(BODIES.map((b) => b.category));
    expect([...cats].sort()).toEqual(['dwarf', 'exoplanet', 'planet', 'star']);
  });

  it('includes all eight planets', () => {
    const planets = BODIES.filter((b) => b.category === 'planet').map((b) => b.id);
    expect(planets).toEqual(['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
  });

  for (const b of BODIES) {
    describe(b.name, () => {
      it('has a place on the map', () => {
        expect(!!b.orbit || !!b.home).toBe(true);
        if (b.orbit?.parent) {
          const parent = getBody(b.orbit.parent) ?? HOST_STARS.find((h) => h.id === b.orbit!.parent);
          expect(parent, `parent ${b.orbit.parent}`).toBeTruthy();
        }
        if (b.orbit) {
          expect(b.orbit.radius).toBeGreaterThan(0);
          expect(b.orbit.period).toBeGreaterThan(0);
          expect(b.orbit.ecc ?? 0).toBeLessThan(0.5);
        }
      });

      it('has valid colours', () => {
        expect(b.visual.base).toMatch(HEX);
        expect(b.visual.shade).toMatch(HEX);
        b.visual.bands?.forEach((c) => expect(c).toMatch(HEX));
        b.visual.spots?.forEach((s) => expect(s.color).toMatch(HEX));
      });

      it('has facts and a fun fact', () => {
        expect(b.facts.length).toBeGreaterThanOrEqual(3);
        expect(b.funFact.length).toBeGreaterThan(10);
        expect(b.blurb.length).toBeGreaterThan(10);
      });

      it('has a sensible ability', () => {
        const a = b.ability;
        expect(a.name).toBeTruthy();
        expect(a.description).toBeTruthy();
        expect(a.speed).toBeGreaterThanOrEqual(0.7);
        expect(a.speed).toBeLessThanOrEqual(1.35);
        if (a.active) {
          expect(a.active.cooldown).toBeGreaterThan(a.active.kind === 'dash' ? 0 : a.active.power);
          expect(a.active.power).toBeGreaterThan(0);
        }
        const hasPerk =
          !!a.active || a.speed !== 1 || !!a.magnet || !!a.shields || !!a.extraLives || !!a.powerMult || !!a.scoreMult;
        expect(hasPerk).toBe(true);
      });
    });
  }
});
