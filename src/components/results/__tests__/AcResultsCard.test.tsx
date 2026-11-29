import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AcResultsCard } from '../AcResultsCard';
import { useCalculatorStore } from '@/store/useCalculatorStore';

describe('AcResultsCard Component & 120% Busbar Suite', () => {
  it('renders AC calculations, breaker metrics, and 120% busbar section without NaN or undefined', () => {
    const markup = renderToStaticMarkup(createElement(AcResultsCard));

    expect(markup).toContain('AC Electrical Calculations');
    expect(markup).toContain('Inverter AC Grid Breaker');
    expect(markup).toContain('Inverter AC Feeder Conductor');
    expect(markup).toContain('AC Isolator Switch');
    expect(markup).toContain('AC Surge Protector (SPD)');
    expect(markup).toContain('Automatic Transfer Switch');
    expect(markup).toContain('Inverter EPS Backup Breaker');
    expect(markup).toContain('120% Busbar Interconnection Compliance (PEC 7.05.1.12)');
    expect(markup).toContain('Main Service OCPD');
    expect(markup).toContain('Solar Backfeed OCPD');
    expect(markup).toContain('Combined Bus Current');
    expect(markup).toContain('Safety Headroom / Max Solar');

    expect(markup).not.toContain('NaN');
    expect(markup).not.toContain('undefined');
    expect(markup).not.toContain('—'); // Zero em dashes
  });

  it('renders detailed technical advisory and busbar mitigation recommendations when overloaded', () => {
    // Default store: 40A solar breaker + 100A main on 100A busbar = 140A > 120A max limit
    useCalculatorStore.getState().setStep2DetailMode('detailed');
    useCalculatorStore.getState().setMainBreaker(100);
    const markup = renderToStaticMarkup(createElement(AcResultsCard));

    expect(markup).toContain('120% Busbar Interconnection Compliance (PEC 7.05.1.12)');
    expect(markup).toContain('BUSBAR OVERLOAD RISK');
    expect(markup).toContain('Busbar overload warning per PEC 2017 Section 7.05.1.12');
    expect(markup).toContain('Option 1: Derate main service breaker');
    expect(markup).toContain('Option 2: Upgrade panelboard busbar');
    expect(markup).toContain('Option 3: Utilize a supply-side connection');
    expect(markup).toContain('WARNING: INVERTER OUTPUT CONNECTION; DO NOT RELOCATE THIS OVERCURRENT DEVICE.');
    expect(markup).not.toContain('—');
  });

  it('renders 120% BUSBAR COMPLIANT badge when main breaker is sized within busbar headroom', () => {
    // 40A solar breaker + 70A main on 100A busbar = 110A <= 120A (compliant with +10A margin)
    useCalculatorStore.getState().setStep2DetailMode('detailed');
    useCalculatorStore.getState().setMainBreaker(70);
    try {
      const markup = renderToStaticMarkup(createElement(AcResultsCard));
      expect(markup).toContain('120% BUSBAR COMPLIANT');
      expect(markup).toContain('Compliant with PEC 2017 Section 7.05.1.12');
      expect(markup).not.toContain('—');
    } finally {
      useCalculatorStore.getState().setMainBreaker(100);
    }
  });
});
