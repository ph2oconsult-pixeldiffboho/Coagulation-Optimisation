
import { CoagulantType, CorrectionChemical } from './types';

/**
 * CHEMICAL ENGINEERING BASIS & STOICHIOMETRY (REFINED)
 * 
 * 1. ALUMINIUM SULPHATE (Liquid Alum)
 *    - Specification: 8.35% Al₂O₃ liquid solution.
 *    - Al content: 8.35% * 0.529 = 4.42% Al
 *    - Alk Consumption: 5.56 mg Alk (as CaCO₃) per mg Al³⁺
 *    - Product basis: 0.0442 * 5.56 = 0.246 mg Alk / mg Product
 * 
 * 2. FERRIC SULPHATE (Fe₂(SO₄)₃)
 *    - Specification: High-strength liquid (e.g., Ferripol 14).
 *    - Fe content: 14.0% Fe w/w.
 *    - Alk Consumption: 2.69 mg Alk (as CaCO₃) per mg Fe³⁺
 *    - Product basis: 0.140 * 2.69 = 0.377 mg Alk / mg Product
 * 
 * 3. FERRIC CHLORIDE (FeCl₃)
 *    - Basis: Standard 40% w/w solution.
 *    - Fe content: 40% * 0.344 = 13.77% Fe
 *    - Product basis: 0.1377 * 2.69 = 0.370 mg Alk / mg Product
 */

export const COAGULANT_PROPERTIES = {
  [CoagulantType.ALUMINIUM_SULPHATE]: {
    activeMetalName: 'Al³⁺',
    activeMetalPercent: 4.42, 
    density: 1.32, 
    alkalinityConsumption: 0.246, 
    kFactor: 2.9, // kg Sludge per kg Al
    atomicWeight: 26.98,
  },
  [CoagulantType.FERRIC_SULPHATE]: {
    activeMetalName: 'Fe³⁺',
    activeMetalPercent: 14.0, 
    density: 1.58, 
    alkalinityConsumption: 0.377, 
    kFactor: 1.9, // kg Sludge per kg Fe
    atomicWeight: 55.85,
  },
  [CoagulantType.FERRIC_CHLORIDE]: {
    activeMetalName: 'Fe³⁺',
    activeMetalPercent: 13.77, 
    density: 1.42, 
    alkalinityConsumption: 0.370, 
    kFactor: 1.9,
    atomicWeight: 55.85,
  },
  [CoagulantType.PAC]: {
    activeMetalName: 'Al³⁺',
    activeMetalPercent: 9.0, 
    density: 1.25, 
    alkalinityConsumption: 0.15, 
    kFactor: 2.9,
    atomicWeight: 26.98,
  },
  [CoagulantType.ACH]: {
    activeMetalName: 'Al³⁺',
    activeMetalPercent: 12.0, 
    density: 1.34, 
    alkalinityConsumption: 0.08, 
    kFactor: 2.9,
    atomicWeight: 26.98,
  },
};

export const CORRECTION_PROPERTIES = {
  [CorrectionChemical.H2SO4_98]: {
    strength: 0.98,
    density: 1.84, 
    alkImpact: -1.02, 
  },
  [CorrectionChemical.LIME]: {
    strength: 1.0, 
    density: 0.6, 
    particleDensity: 2.24, 
    alkImpact: 1.35, 
  },
  [CorrectionChemical.NAOH_25]: {
    strength: 0.25,
    density: 1.27, 
    alkImpact: 0.3125, 
  },
  [CorrectionChemical.NAOH_40]: {
    strength: 0.40,
    density: 1.43, 
    alkImpact: 0.5, 
  },
};
