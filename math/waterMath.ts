
import { WaterQualityParams, CoagulantType } from '../types';
import { COAGULANT_PROPERTIES } from '../constants';

export const calculateSUVA = (uv254: number, doc: number): number => {
  if (doc <= 0) return 0;
  return (uv254 / doc) * 100;
};

export const estimateBaselineDose = (params: WaterQualityParams, coagType: CoagulantType): number => {
  const suva = calculateSUVA(params.uv254, params.doc);
  const coagProp = (COAGULANT_PROPERTIES as any)[coagType];
  
  // Base NOM removal ratios (mg-Metal per mg-DOC)
  // These ratios are typically calibrated for Aluminium.
  let alRatio = 0.5;
  if (suva > 4) alRatio = 1.2;
  else if (suva > 2) alRatio = 0.8;

  // Stoichiometric correction factor for Iron (Fe is heavier than Al)
  // Factor = (Atomic Weight Metal / Atomic Weight Al)
  // For Al, factor = 1.0. For Fe, factor = 55.85 / 26.98 ≈ 2.07.
  const atomicWeightAl = 26.98;
  const stoichiometricFactor = coagProp.atomicWeight / atomicWeightAl;
  
  const targetRatio = alRatio * stoichiometricFactor;

  // Final metal mass dose (mg/L metal ion)
  const metalDose = (params.doc * targetRatio) + (params.turbidity * 0.05 * stoichiometricFactor);
  
  // Return mg/L commercial product solution
  return (metalDose / (coagProp.activeMetalPercent / 100));
};

/**
 * WRc TR189 Sludge Production Formula
 * 
 * Formula: S = (D * k) + (T * 1.5) + (C * 0.2)
 * 
 * @param activeMetalDose - Dose of Al or Fe in mg/L
 * @param turbidity - Raw water turbidity in NTU (1 NTU ≈ 1.5 mg/L SS)
 * @param colour - Raw water colour in Pt-Co (1 Pt-Co ≈ 0.2 mg/L Organics)
 * @param kFactor - Specific solids yield (2.9 for Al, 1.9 for Fe)
 * @returns Total Dry Solids in kg/ML (equivalent to mg/L)
 */
export const calculateSludgeTR189 = (
  activeMetalDose: number, 
  turbidity: number, 
  colour: number, 
  kFactor: number
): number => {
  const metalContribution = activeMetalDose * kFactor;
  const ssContribution = turbidity * 1.5;
  const organicContribution = colour * 0.2;
  
  return metalContribution + ssContribution + organicContribution;
};

export const calculatePercentile = (arr: number[], percentile: number): number => {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const index = (percentile / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  if (upper >= sorted.length) return sorted[lower];
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
};

export const calculateAverage = (arr: number[]): number => {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
};

export const calculatePearsonCorrelation = (x: number[], y: number[]): number => {
  const n = x.length;
  if (n !== y.length || n === 0) return 0;

  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
    sumXY += x[i] * y[i];
    sumX2 += x[i] * x[i];
    sumY2 += y[i] * y[i];
  }

  const num = n * sumXY - sumX * sumY;
  const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  
  if (den === 0) return 0;
  return num / den;
};
