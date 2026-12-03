/**
 * National Structural Code of the Philippines (NSCP 2015) & ASCE 7-16
 * Rooftop Solar PV Structural Dead Load & Typhoon Wind Uplift Assessment Engine
 *
 * Implements deterministic structural engineering checks for roof-mounted PV arrays:
 * 1. Distributed Dead Load:
 *    Sums PV module mass, AL6005-T5 aluminum rails, and SUS304 mounting hardware
 *    across total array footprint area (kg/m2 and kPa).
 * 2. Velocity Pressure & Wind Uplift (NSCP 2015 Section 207 / ASCE 7):
 *    q_h = 0.613 * K_z * K_zt * K_d * V^2 (Pa)
 *    Evaluates net wind uplift demand against L-foot bracket uplift resistance (>= 3.8 kN/pt)
 *    and computes anchor uplift safety factor.
 */

export const DEFAULT_DESIGN_WIND_SPEED_MPS = 60; // 216 km/h rated mounting hardware design gust
export const DEFAULT_MODULE_AREA_M2 = 2.58; // Standard 2.278 m x 1.134 m 500W-600W module
export const DEFAULT_MODULE_WEIGHT_KG = 27.5; // Typical tempered-glass aluminum frame module mass
export const DEFAULT_RAIL_WEIGHT_KG_PER_M = 1.15; // AL6005-T5 40x28mm extruded rail mass
export const DEFAULT_HARDWARE_MASS_PER_PANEL_KG = 1.2; // Clamps, L-feet, splices, grounding
export const DEFAULT_RAIL_LENGTH_M = 2.2;
export const RATED_L_FOOT_UPLIFT_KN = 3.8; // Certified L-foot uplift resistance per bracket
export const MIN_REQUIRED_UPLIFT_SAFETY_FACTOR = 1.5;
export const TYPICAL_ROOF_COLLATERAL_LIMIT_KG_M2 = 25.0; // Conservative residential purlin collateral allowance

export interface StructuralLoadParams {
  panelCount: number;
  railCount: number;
  lFootCount: number;
  designWindSpeedMps?: number;
  moduleAreaM2?: number;
  moduleWeightKg?: number;
  exposureKz?: number;
  topographicKzt?: number;
  directionalityKd?: number;
  upliftPressureCoeff?: number;
}

export interface StructuralLoadResult {
  panelCount: number;
  arrayFootprintM2: number;
  totalDeadLoadKg: number;
  distributedDeadLoadKgM2: number;
  distributedDeadLoadKpa: number;
  designWindSpeedMps: number;
  designWindSpeedKph: number;
  velocityPressureKpa: number;
  netUpliftPressureKpa: number;
  totalUpliftForceKn: number;
  upliftPerAnchorKn: number;
  anchorCapacityKn: number;
  upliftSafetyFactor: number;
  isDeadLoadSafe: boolean;
  isUpliftSafe: boolean;
  status: 'compliant' | 'reinforcement_recommended';
  advisory: string;
}

/**
 * Computes NSCP 2015 wind velocity pressure q_h in kPa:
 * q_h = 0.613 * K_z * K_zt * K_d * V^2 / 1000
 */
export function calculateWindVelocityPressureKpa(
  windSpeedMps: number = DEFAULT_DESIGN_WIND_SPEED_MPS,
  exposureKz: number = 0.9,
  topographicKzt: number = 1.0,
  directionalityKd: number = 0.85
): number {
  const safeSpeed = Math.max(0, windSpeedMps);
  const qPa = 0.613 * exposureKz * topographicKzt * directionalityKd * (safeSpeed * safeSpeed);
  return Number((qPa / 1000).toFixed(2));
}

/**
 * Evaluates structural roof dead load and typhoon wind uplift safety margins for a PV array.
 */
export function calculateStructuralLoad(
  params: StructuralLoadParams
): StructuralLoadResult {
  const safePanels = Math.max(1, params.panelCount);
  const safeRails = Math.max(2, params.railCount);
  const safeLFoot = Math.max(4, params.lFootCount);

  const moduleArea = params.moduleAreaM2 && params.moduleAreaM2 > 0
    ? params.moduleAreaM2
    : DEFAULT_MODULE_AREA_M2;
  const moduleWeight = params.moduleWeightKg && params.moduleWeightKg > 0
    ? params.moduleWeightKg
    : DEFAULT_MODULE_WEIGHT_KG;

  const windSpeedMps = params.designWindSpeedMps !== undefined
    ? Math.max(0, params.designWindSpeedMps)
    : DEFAULT_DESIGN_WIND_SPEED_MPS;
  const windSpeedKph = Math.round(windSpeedMps * 3.6);

  const exposureKz = params.exposureKz ?? 0.9;
  const topographicKzt = params.topographicKzt ?? 1.0;
  const directionalityKd = params.directionalityKd ?? 0.85;
  const upliftCoeff = params.upliftPressureCoeff ?? 1.1;

  const arrayFootprintM2 = Number((safePanels * moduleArea).toFixed(2));

  const panelsMassKg = safePanels * moduleWeight;
  const railsMassKg = safeRails * DEFAULT_RAIL_LENGTH_M * DEFAULT_RAIL_WEIGHT_KG_PER_M;
  const hardwareMassKg = safePanels * DEFAULT_HARDWARE_MASS_PER_PANEL_KG;

  const totalDeadLoadKg = Number((panelsMassKg + railsMassKg + hardwareMassKg).toFixed(1));
  const distributedDeadLoadKgM2 = Number((totalDeadLoadKg / arrayFootprintM2).toFixed(1));
  const distributedDeadLoadKpa = Number(((distributedDeadLoadKgM2 * 9.81) / 1000).toFixed(2));

  const velocityPressureKpa = calculateWindVelocityPressureKpa(
    windSpeedMps,
    exposureKz,
    topographicKzt,
    directionalityKd
  );
  const netUpliftPressureKpa = Number((velocityPressureKpa * upliftCoeff).toFixed(2));

  const totalUpliftForceKn = Number((netUpliftPressureKpa * arrayFootprintM2).toFixed(2));
  const upliftPerAnchorKn = Number((totalUpliftForceKn / safeLFoot).toFixed(2));
  const anchorCapacityKn = RATED_L_FOOT_UPLIFT_KN;

  const upliftSafetyFactor = upliftPerAnchorKn > 0
    ? Number((anchorCapacityKn / upliftPerAnchorKn).toFixed(2))
    : 99.0;

  const isDeadLoadSafe = distributedDeadLoadKgM2 <= TYPICAL_ROOF_COLLATERAL_LIMIT_KG_M2;
  const isUpliftSafe = upliftSafetyFactor >= MIN_REQUIRED_UPLIFT_SAFETY_FACTOR;
  const status: StructuralLoadResult['status'] =
    isDeadLoadSafe && isUpliftSafe ? 'compliant' : 'reinforcement_recommended';

  let advisory: string;

  if (status === 'compliant') {
    advisory = `Structurally compliant under NSCP 2015 wind exposure (${windSpeedMps} m/s / ${windSpeedKph} km/h). Total array dead load of ${totalDeadLoadKg} kg (${distributedDeadLoadKgM2} kg/m2) stays well within standard metal purlin collateral capacity. Wind uplift demand of ${upliftPerAnchorKn} kN per L-foot bracket provides a ${upliftSafetyFactor}x safety factor against the ${anchorCapacityKn} kN anchor rating.`;
  } else if (!isUpliftSafe) {
    advisory = `Wind uplift advisory: At ${windSpeedMps} m/s (${windSpeedKph} km/h), uplift demand reaches ${upliftPerAnchorKn} kN per L-foot anchor (safety factor ${upliftSafetyFactor}x, below ${MIN_REQUIRED_UPLIFT_SAFETY_FACTOR}x target). Reduce purlin L-foot bracket spacing below 1.0 m or install supplemental anchors in roof corner/edge zones.`;
  } else {
    advisory = `Roof dead load advisory: Distributed weight of ${distributedDeadLoadKgM2} kg/m2 exceeds conservative ${TYPICAL_ROOF_COLLATERAL_LIMIT_KG_M2} kg/m2 purlin allowance. Verify existing roof truss gauge and purlin spacing prior to mounting.`;
  }

  return {
    panelCount: safePanels,
    arrayFootprintM2,
    totalDeadLoadKg,
    distributedDeadLoadKgM2,
    distributedDeadLoadKpa,
    designWindSpeedMps: windSpeedMps,
    designWindSpeedKph: windSpeedKph,
    velocityPressureKpa,
    netUpliftPressureKpa,
    totalUpliftForceKn,
    upliftPerAnchorKn,
    anchorCapacityKn,
    upliftSafetyFactor,
    isDeadLoadSafe,
    isUpliftSafe,
    status,
    advisory,
  };
}
