import { describe, it, expect } from 'vitest';
import {
  calculate120PercentBusbarRule,
  recommendBusbarSize,
  recommendMainBreakerDerate,
  resolveStandardBusbarRating,
} from '../busbarInterconnection';

describe('120% Busbar Interconnection Engine (PEC 2017 Section 7.05.1.12 / NEC 705.12)', () => {
  describe('resolveStandardBusbarRating', () => {
    it('resolves standard commercial busbar sizes', () => {
      expect(resolveStandardBusbarRating(80)).toBe(100);
      expect(resolveStandardBusbarRating(100)).toBe(100);
      expect(resolveStandardBusbarRating(110)).toBe(125);
      expect(resolveStandardBusbarRating(175)).toBe(200);
      expect(resolveStandardBusbarRating(500)).toBe(600);
    });
  });

  describe('recommendBusbarSize', () => {
    it('recommends minimum busbar size for combined main and solar feeds', () => {
      // 100A main + 40A solar = 140A / 1.20 = 116.67A -> Next standard is 125A
      expect(recommendBusbarSize(100, 40)).toBe(125);

      // 100A main + 60A solar = 160A / 1.20 = 133.33A -> Next standard is 150A
      expect(recommendBusbarSize(100, 60)).toBe(150);

      // 200A main + 50A solar = 250A / 1.20 = 208.33A -> Next standard is 225A
      expect(recommendBusbarSize(200, 50)).toBe(225);
    });
  });

  describe('recommendMainBreakerDerate', () => {
    it('determines the highest standard main breaker that restores 120% compliance', () => {
      // 100A busbar (120A limit), 40A solar breaker
      // Max main = 120 - 40 = 80A -> Standard size 80A
      expect(recommendMainBreakerDerate(100, 40)).toBe(80);

      // 100A busbar (120A limit), 32A solar breaker
      // Max main = 120 - 32 = 88A -> Standard size 80A
      expect(recommendMainBreakerDerate(100, 32)).toBe(80);

      // 100A busbar (120A limit), 50A solar breaker
      // Max main = 120 - 50 = 70A -> Standard size 70A
      expect(recommendMainBreakerDerate(100, 50)).toBe(70);
    });
  });

  describe('calculate120PercentBusbarRule', () => {
    it('validates compliant residential 100A service with 20A solar backfeed', () => {
      // 100A main + 20A solar = 120A on 100A busbar (120% = 120A, exactly compliant)
      const result = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 20,
        busbarRatingA: 100,
      });

      expect(result.isCompliant).toBe(true);
      expect(result.status).toBe('compliant');
      expect(result.maxAllowableCombinedA).toBe(120);
      expect(result.combinedCurrentA).toBe(120);
      expect(result.marginA).toBe(0);
      expect(result.maxSolarBreakerA).toBe(20);
      expect(result.recommendedMainDerateA).toBeNull();
      expect(result.advisory).toContain('Compliant with PEC 2017 Section 7.05.1.12');
    });

    it('validates compliant installation with positive safety margin', () => {
      // 100A main + 15A solar on 100A busbar (margin = 120 - 115 = 5A)
      const result = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 15,
        busbarRatingA: 100,
      });

      expect(result.isCompliant).toBe(true);
      expect(result.marginA).toBe(5);
      expect(result.maxSolarBreakerA).toBe(20);
    });

    it('identifies busbar overload and provides actionable mitigation recommendations', () => {
      // 100A main + 40A solar on 100A busbar (combined 140A > 120A max limit)
      const result = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 40,
        busbarRatingA: 100,
      });

      expect(result.isCompliant).toBe(false);
      expect(result.status).toBe('busbar_overloaded');
      expect(result.marginA).toBe(-20);
      expect(result.recommendedMainDerateA).toBe(80);
      expect(result.minRequiredBusbarRatingA).toBe(125);
      expect(result.advisory).toContain('Busbar overload warning');
      expect(result.advisory).toContain('Option 1: Derate main service breaker');
      expect(result.advisory).toContain('Option 2: Upgrade panelboard busbar');
      expect(result.advisory).toContain('Option 3: Utilize a supply-side connection');
    });

    it('defaults busbar rating intelligently when omitted', () => {
      const result = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 25,
      });

      expect(result.busbarRatingA).toBe(100);
      expect(result.maxAllowableCombinedA).toBe(120);
    });

    it('contains strictly zero em dashes in generated advisories and labels', () => {
      const compliant = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 20,
        busbarRatingA: 100,
      });

      const overloaded = calculate120PercentBusbarRule({
        mainBreakerA: 100,
        solarBreakerA: 50,
        busbarRatingA: 100,
      });

      expect(compliant.advisory).not.toContain('—');
      expect(compliant.requiredBreakerLocation).not.toContain('—');
      expect(compliant.directoryLabelWarning).not.toContain('—');

      expect(overloaded.advisory).not.toContain('—');
      expect(overloaded.requiredBreakerLocation).not.toContain('—');
      expect(overloaded.directoryLabelWarning).not.toContain('—');
    });
  });
});
