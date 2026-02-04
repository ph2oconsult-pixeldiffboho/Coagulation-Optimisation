
export interface WaterQualityParams {
  ph: number;
  conductivity: number;
  temperature: number;
  colour: number;
  turbidity: number;
  uv254: number;
  doc: number;
  algalCellCount: number;
  alkalinity: number;
}

export interface TimeSeriesPoint extends WaterQualityParams {
  date: string;
  predictedCoagDose?: number;
  predictedSludge?: number;
}

export interface RawWaterData {
  average: WaterQualityParams;
  p99: WaterQualityParams;
  flowRate: number; // m³/h
}

export enum CoagulantType {
  ALUMINIUM_SULPHATE = 'Aluminium Sulphate',
  FERRIC_SULPHATE = 'Ferric Sulphate',
  FERRIC_CHLORIDE = 'Ferric Chloride',
  PAC = 'Poly Aluminium Chloride (PAC)',
  ACH = 'Aluminium Chlorohydrate (ACH)'
}

export enum CorrectionChemical {
  H2SO4_98 = '98% H₂SO₄ (Sulphuric Acid)',
  LIME = 'Ca(OH)₂ (Lime)',
  NAOH_25 = '25% NaOH (Sodium Hydroxide)',
  NAOH_40 = '40% NaOH (Sodium Hydroxide)'
}

export enum CalculationMode {
  AI_OPTIMIZED = 'AI-Optimized (Gemini)',
  CUSTOM_MODEL = 'Custom Empirical Model'
}

export enum CustomModelTarget {
  PRODUCT = 'Commercial Product',
  METAL = 'Active Metal Ion'
}

export interface CustomModelConfig {
  docCoeff: number;
  turbCoeff: number;
  colourCoeff: number;
  uv254Coeff: number;
  constant: number;
  target: CustomModelTarget;
}

export interface CalculationResults {
  optimumCoagulantDose: number; // mg/L product
  activeMetalDose: number; // mg/L as Al³⁺ or Fe³⁺
  correctionChemicalDose: number; // mg/L
  alkalinityChange: number; // mg/L as CaCO₃
  finalAlkalinity: number; // mg/L as CaCO₃
  sludgeProduction: number; // kg/ML
  storageSize: number; // m³
  pumpSize: number; // L/h
}
