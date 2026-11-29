/**
 * Philippine Electrical Code (PEC) 2017 Section 7.05.1.12 & NEC Article 705.12(B)
 * 120% Busbar Interconnection & Load Center Sizing Engine
 *
 * Implements deterministic panelboard busbar compliance for solar PV backfeed:
 * 1. 120% Ampacity Rule:
 *    Combined rating of all overcurrent devices supplying power to the busbar
 *    (Utility Main OCPD + Solar Backfeed OCPD) must not exceed 120% of the busbar rating:
 *    (I_main + I_solar) <= 1.20 * I_busbar
 *
 * 2. Maximum Allowable Solar Backfeed Capacity:
 *    I_solar,max = (1.20 * I_busbar) - I_main
 *
 * 3. Physical Placement & Labeling Mandate:
 *    Under the 120% rule, the solar backfeed breaker must be located at the opposite end
 *    (far end) of the busbar from the utility main supply, with a permanent warning label.
 *
 * 4. Mitigation Strategies when Overloaded:
 *    - Main breaker derating (e.g. from 100A to 80A or 70A)
 *    - Panelboard busbar upgrade (e.g. from 100A to 125A or 200A busbar)
 *    - Supply-side connection (line-side tap ahead of the main breaker per PEC 7.05.1.12(A))
 */

export const STANDARD_BUSBAR_SIZES: readonly number[] = [100, 125, 150, 200, 225, 400, 600];
export const STANDARD_BREAKER_SIZES: readonly number[] = [
  15, 20, 25, 30, 32, 40, 50, 60, 63, 70, 80, 90, 100, 125, 150, 175, 200, 225, 250, 400,
];

export interface BusbarInterconnectionParams {
  solarBreakerA: number;
  mainBreakerA: number;
  busbarRatingA?: number | null;
}

export interface BusbarInterconnectionResult {
  solarBreakerA: number;
  mainBreakerA: number;
  busbarRatingA: number;
  maxAllowableCombinedA: number;
  combinedCurrentA: number;
  marginA: number;
  maxSolarBreakerA: number;
  isCompliant: boolean;
  status: 'compliant' | 'busbar_overloaded';
  recommendedMainDerateA: number | null;
  minRequiredBusbarRatingA: number;
  requiredBreakerLocation: string;
  directoryLabelWarning: string;
  advisory: string;
}

/**
 * Finds the nearest standard busbar frame rating matching or exceeding the given ampacity.
 */
export function resolveStandardBusbarRating(ampacity: number): number {
  const match = STANDARD_BUSBAR_SIZES.find((size) => size >= ampacity);
  return match || STANDARD_BUSBAR_SIZES[STANDARD_BUSBAR_SIZES.length - 1];
}

/**
 * Calculates the highest standard main breaker amperage that satisfies the 120% rule
 * without replacing the existing busbar:
 * I_main <= (1.20 * I_busbar) - I_solar
 */
export function recommendMainBreakerDerate(
  busbarRatingA: number,
  solarBreakerA: number
): number | null {
  const maxAllowableMain = 1.2 * busbarRatingA - solarBreakerA;
  if (maxAllowableMain <= 0) return null;

  const validSizes = STANDARD_BREAKER_SIZES.filter((size) => size <= maxAllowableMain);
  if (validSizes.length === 0) return null;
  return validSizes[validSizes.length - 1];
}

/**
 * Recommends the minimum standard busbar size required to support the combined main
 * and solar backfeed breakers without derating:
 * I_busbar >= (I_main + I_solar) / 1.20
 */
export function recommendBusbarSize(mainBreakerA: number, solarBreakerA: number): number {
  const minRequiredBusbar = (mainBreakerA + solarBreakerA) / 1.2;
  return resolveStandardBusbarRating(minRequiredBusbar);
}

/**
 * Computes 120% busbar rule compliance and technical interconnection guidance.
 */
export function calculate120PercentBusbarRule(
  params: BusbarInterconnectionParams
): BusbarInterconnectionResult {
  const safeSolarBreaker = Math.max(0, params.solarBreakerA);
  const safeMainBreaker = Math.max(0, params.mainBreakerA);

  // If busbar rating is not explicitly provided, default to the main breaker rating
  // or minimum standard 100A panelboard busbar
  const busbarRating =
    params.busbarRatingA && params.busbarRatingA > 0
      ? params.busbarRatingA
      : Math.max(100, resolveStandardBusbarRating(safeMainBreaker));

  const maxAllowableCombinedA = Number((1.2 * busbarRating).toFixed(1));
  const combinedCurrentA = Number((safeMainBreaker + safeSolarBreaker).toFixed(1));
  const marginA = Number((maxAllowableCombinedA - combinedCurrentA).toFixed(1));
  const maxSolarBreakerA = Math.max(0, Number((maxAllowableCombinedA - safeMainBreaker).toFixed(1)));

  const isCompliant = combinedCurrentA <= maxAllowableCombinedA;
  const status: BusbarInterconnectionResult['status'] = isCompliant ? 'compliant' : 'busbar_overloaded';

  const minRequiredBusbarRatingA = recommendBusbarSize(safeMainBreaker, safeSolarBreaker);
  const recommendedMainDerateA = isCompliant ? null : recommendMainBreakerDerate(busbarRating, safeSolarBreaker);

  const requiredBreakerLocation =
    'Opposite end of the panelboard busbar from utility service main disconnect (far-end connection).';
  const directoryLabelWarning =
    'WARNING: INVERTER OUTPUT CONNECTION; DO NOT RELOCATE THIS OVERCURRENT DEVICE.';

  let advisory: string;

  if (isCompliant) {
    advisory = `Compliant with PEC 2017 Section 7.05.1.12 & NEC 705.12(B). The combined main (${safeMainBreaker} A) and solar backfeed (${safeSolarBreaker} A) supply totals ${combinedCurrentA} A, comfortably within the 120% busbar limit (${maxAllowableCombinedA} A for ${busbarRating} A busbar) with ${marginA} A headroom. Locate the solar backfeed breaker at the opposite end of the busbar and attach standard cautionary directory label.`;
  } else {
    const excessA = Math.abs(marginA);
    const derateText = recommendedMainDerateA
      ? `Option 1: Derate main service breaker from ${safeMainBreaker} A to ${recommendedMainDerateA} A (if calculated building load permits). `
      : '';
    advisory = `Busbar overload warning per PEC 2017 Section 7.05.1.12: Combined supply (${safeMainBreaker} A main + ${safeSolarBreaker} A solar = ${combinedCurrentA} A) exceeds 120% capacity limit of the ${busbarRating} A busbar (${maxAllowableCombinedA} A) by ${excessA} A. ${derateText}Option 2: Upgrade panelboard busbar to at least ${minRequiredBusbarRatingA} A. Option 3: Utilize a supply-side connection (line-side tap ahead of main disconnect per PEC 7.05.1.12(A)).`;
  }

  return {
    solarBreakerA: safeSolarBreaker,
    mainBreakerA: safeMainBreaker,
    busbarRatingA: busbarRating,
    maxAllowableCombinedA,
    combinedCurrentA,
    marginA,
    maxSolarBreakerA,
    isCompliant,
    status,
    recommendedMainDerateA,
    minRequiredBusbarRatingA,
    requiredBreakerLocation,
    directoryLabelWarning,
    advisory,
  };
}
