import { describe, it, expect } from 'vitest';
import {
  calculateWindVelocityPressureKpa,
  calculateStructuralLoad,
  DEFAULT_DESIGN_WIND_SPEED_MPS,
  RATED_L_FOOT_UPLIFT_KN,
} from '../structuralLoad';

describe('Rooftop Solar Structural Dead Load & Typhoon Wind Uplift Engine (NSCP 2015)', () => {
  describe('calculateWindVelocityPressureKpa', () => {
    it('calculates velocity pressure accurately at 60 m/s default typhoon speed', () => {
      // q_h = 0.613 * 0.90 * 1.0 * 0.85 * 3600 / 1000 = 1.688 -> 1.69 kPa
      const qkPa = calculateWindVelocityPressureKpa(DEFAULT_DESIGN_WIND_SPEED_MPS);
      expect(qkPa).toBeCloseTo(1.69, 2);
    });

    it('scales quadratically with wind speed', () => {
      const q30 = calculateWindVelocityPressureKpa(30);
      const q60 = calculateWindVelocityPressureKpa(60);
      expect(q60).toBeCloseTo(q30 * 4, 1);
    });
  });

  describe('calculateStructuralLoad', () => {
    it('computes compliant roof dead load and L-foot uplift safety factor for standard 10-panel array', () => {
      // 10 panels -> ~11 rails, ~28 L-feet
      const result = calculateStructuralLoad({
        panelCount: 10,
        railCount: 11,
        lFootCount: 28,
      });

      expect(result.panelCount).toBe(10);
      expect(result.arrayFootprintM2).toBeCloseTo(25.8, 1);
      expect(result.totalDeadLoadKg).toBeGreaterThan(300);
      expect(result.distributedDeadLoadKgM2).toBeLessThan(15);
      expect(result.isDeadLoadSafe).toBe(true);

      // Uplift pressure ~1.86 kPa * 25.8 m2 = ~47.99 kN / 28 L-feet = ~1.71 kN/anchor
      // Safety factor = 3.8 / 1.71 = ~2.22x >= 1.5x
      expect(result.upliftPerAnchorKn).toBeLessThan(RATED_L_FOOT_UPLIFT_KN);
      expect(result.upliftSafetyFactor).toBeGreaterThan(1.5);
      expect(result.isUpliftSafe).toBe(true);
      expect(result.status).toBe('compliant');
      expect(result.advisory).toContain('Structurally compliant under NSCP 2015');
    });

    it('flags reinforcement_recommended under extreme super-typhoon gusts with sparse anchors', () => {
      // 85 m/s (~306 kph) with sparse L-feet anchors
      const result = calculateStructuralLoad({
        panelCount: 10,
        railCount: 10,
        lFootCount: 12,
        designWindSpeedMps: 85,
      });

      expect(result.isUpliftSafe).toBe(false);
      expect(result.upliftSafetyFactor).toBeLessThan(1.5);
      expect(result.status).toBe('reinforcement_recommended');
      expect(result.advisory).toContain('Wind uplift advisory');
      expect(result.advisory).toContain('Reduce purlin L-foot bracket spacing');
    });

    it('flags dead load advisory if unusually heavy modules exceed purlin threshold', () => {
      const result = calculateStructuralLoad({
        panelCount: 8,
        railCount: 9,
        lFootCount: 24,
        moduleWeightKg: 75, // heavy glass/BIPV slate
      });

      expect(result.isDeadLoadSafe).toBe(false);
      expect(result.status).toBe('reinforcement_recommended');
      expect(result.advisory).toContain('Roof dead load advisory');
    });

    it('contains strictly zero em dashes in generated advisories', () => {
      const compliant = calculateStructuralLoad({
        panelCount: 12,
        railCount: 13,
        lFootCount: 33,
      });
      const upliftRisk = calculateStructuralLoad({
        panelCount: 10,
        railCount: 10,
        lFootCount: 10,
        designWindSpeedMps: 85,
      });
      const deadLoadRisk = calculateStructuralLoad({
        panelCount: 8,
        railCount: 9,
        lFootCount: 24,
        moduleWeightKg: 80,
      });

      expect(compliant.advisory).not.toContain('—');
      expect(upliftRisk.advisory).not.toContain('—');
      expect(deadLoadRisk.advisory).not.toContain('—');
    });
  });
});
