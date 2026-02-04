import React, { useState, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import { 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  AreaChart, 
  Area,
  ScatterChart,
  Scatter,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { 
  WaterQualityParams, 
  CoagulantType, 
  CorrectionChemical,
  CustomModelTarget,
  TimeSeriesPoint,
  CalculationMode,
  CustomModelConfig
} from './types';
import { COAGULANT_PROPERTIES, CORRECTION_PROPERTIES } from './constants';
import { calculateSludgeTR189, calculateAverage, calculatePercentile, calculatePearsonCorrelation, estimateBaselineDose } from './math/waterMath';

// Unified high-contrast theme colors
const COLORS = {
  primaryGold: '#fbbf24',
  secondaryGold: '#d97706',
  mutedGold: '#78350f',
  bgNavy: '#0f172a',
  cardNavy: '#1e293b',
  borderNavy: '#334155',
  coag: '#fcd34d',
  corr: '#fbbf24',
  sludge: '#f59e0b',
  sludgeMetal: '#fbbf24',
  sludgeSS: '#fde047',
  sludgeOrg: '#fefce8'
};

const InputField = ({ label, value, onChange, step = 1, min = 0, max, unit }: any) => (
  <div className="flex flex-col gap-1">
    <div className="flex justify-between items-center px-1">
      <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wide truncate">
        {label}
      </label>
      {unit && <span className="text-[8px] font-bold text-slate-500 uppercase">{unit}</span>}
    </div>
    <input
      type="number"
      value={value === 0 && label !== 'Constant' ? '' : value}
      step={step}
      min={min}
      max={max}
      placeholder="0"
      onChange={(e) => {
        const val = e.target.value;
        const num = val === '' ? 0 : parseFloat(val);
        onChange(num);
      }}
      className="px-3 py-1.5 text-[12px] bg-slate-950 border border-slate-800 rounded-lg text-yellow-400 focus:ring-1 focus:ring-yellow-400 outline-none w-full font-bold transition-all placeholder-slate-700"
    />
  </div>
);

const App: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Operational State
  const [flowRate, setFlowRate] = useState<number>(150);
  const [storageDays, setStorageDays] = useState<number>(14);
  const [sludgeDSPercent, setSludgeDSPercent] = useState<number>(1.5);
  const [limeSlurryStrength, setLimeSlurryStrength] = useState<number>(5);
  const [limePurity, setLimePurity] = useState<number>(95);

  // Model Configuration
  const [calcMode, setCalcMode] = useState<CalculationMode>(CalculationMode.CUSTOM_MODEL);
  const [modelConfig, setModelConfig] = useState<CustomModelConfig>({
    docCoeff: 1.2,
    turbCoeff: 0.1,
    colourCoeff: 0.05,
    uv254Coeff: 10,
    constant: 2.0,
    target: CustomModelTarget.PRODUCT
  });

  // Economic Registry
  const [coagUnitPrices, setCoagUnitPrices] = useState<Record<CoagulantType, number>>({
    [CoagulantType.ALUMINIUM_SULPHATE]: 450,
    [CoagulantType.FERRIC_SULPHATE]: 550,
    [CoagulantType.FERRIC_CHLORIDE]: 600,
    [CoagulantType.PAC]: 850,
    [CoagulantType.ACH]: 1250,
  });

  const [corrUnitPrices, setCorrUnitPrices] = useState<Record<CorrectionChemical, number>>({
    [CorrectionChemical.H2SO4_98]: 350,
    [CorrectionChemical.LIME]: 280,
    [CorrectionChemical.NAOH_25]: 420,
    [CorrectionChemical.NAOH_40]: 580,
  });

  const [sludgeDisposalPrice, setSludgeDisposalPrice] = useState<number>(8);
  const [sludgeDistance, setSludgeDistance] = useState<number>(25);
  const [sludgeTransportRate, setSludgeTransportRate] = useState<number>(2.5);
  const [sludgeTankerCapacity, setSludgeTankerCapacity] = useState<number>(20);
  
  // Matrix State
  const [p5Params, setP5Params] = useState<WaterQualityParams>({
    ph: 6.80, conductivity: 350, temperature: 5, colour: 15, turbidity: 2, uv254: 0.080, doc: 3.5, algalCellCount: 50, alkalinity: 40,
  });
  const [avgParams, setAvgParams] = useState<WaterQualityParams>({
    ph: 7.20, conductivity: 450, temperature: 15, colour: 45, turbidity: 8, uv254: 0.150, doc: 6.5, algalCellCount: 500, alkalinity: 80,
  });
  const [p99Params, setP99Params] = useState<WaterQualityParams>({
    ph: 7.50, conductivity: 550, temperature: 25, colour: 120, turbidity: 25, uv254: 0.250, doc: 10, algalCellCount: 2000, alkalinity: 95,
  });

  const [globalDoseBasis, setGlobalDoseBasis] = useState<CustomModelTarget>(CustomModelTarget.PRODUCT);
  const [selectedCoagulant, setSelectedCoagulant] = useState<CoagulantType>(CoagulantType.ALUMINIUM_SULPHATE);
  const [selectedCorrection, setSelectedCorrection] = useState<CorrectionChemical>(CorrectionChemical.NAOH_25);
  const [timeSeriesData, setTimeSeriesData] = useState<TimeSeriesPoint[]>([]);

  const parameterList = [
    { id: 'ph', label: 'pH', step: 0.01, decimals: 2 },
    { id: 'alkalinity', label: 'Alk (CaCO₃)', step: 1, decimals: 1 },
    { id: 'turbidity', label: 'Turb (NTU)', step: 0.1, decimals: 2 },
    { id: 'colour', label: 'Col (Pt-Co)', step: 1, decimals: 1 },
    { id: 'doc', label: 'DOC (mg/L)', step: 0.1, decimals: 2 },
    { id: 'uv254', label: 'UV₂₅₄ (cm⁻¹)', step: 0.001, decimals: 3 },
    { id: 'temperature', label: 'Temp (°C)', step: 0.5, decimals: 1 },
    { id: 'conductivity', label: 'Cond (µS/cm)', step: 1, decimals: 0 }
  ];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary', cellDates: true });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(ws) as any[];
        const parsed: TimeSeriesPoint[] = data.map(row => {
          const find = (keys: string[]) => {
            const k = Object.keys(row).find(rk => keys.some(tk => rk.toLowerCase().includes(tk)));
            return k ? parseFloat(row[k]) : 0;
          };
          return {
            date: row.Date instanceof Date ? row.Date.toLocaleDateString() : String(row.Date || 'N/A'),
            ph: find(['ph']), alkalinity: find(['alk']), turbidity: find(['turb']), colour: find(['col']),
            doc: find(['doc']), uv254: find(['uv', '254']), temperature: find(['temp']), conductivity: find(['cond']), algalCellCount: find(['algae'])
          };
        }).filter(p => !isNaN(p.ph) && p.ph > 0);
        if (parsed.length > 0) {
          setTimeSeriesData(parsed);
          const fields = parameterList.map(p => p.id);
          const nP5: any = {}, nAvg: any = {}, nP99: any = {};
          fields.forEach(f => {
            const vals = parsed.map(v => (v as any)[f] || 0);
            nP5[f] = calculatePercentile(vals, 5);
            nAvg[f] = calculateAverage(vals); 
            nP99[f] = calculatePercentile(vals, 99);
          });
          setP5Params(nP5); setAvgParams(nAvg); setP99Params(nP99);
        }
      } catch (err) { alert("Format Error"); }
    };
    reader.readAsBinaryString(file);
  };

  const getDoseForParams = (params: WaterQualityParams, coagType: CoagulantType): number => {
    const coagProp = (COAGULANT_PROPERTIES as any)[coagType];
    if (calcMode === CalculationMode.CUSTOM_MODEL) {
      const { docCoeff, turbCoeff, colourCoeff, uv254Coeff, constant, target } = modelConfig;
      const rawCalc = (params.doc * docCoeff) + 
                      (params.turbidity * turbCoeff) + 
                      (params.colour * colourCoeff) + 
                      (params.uv254 * uv254Coeff) + 
                      constant;
      
      const val = Math.max(0, rawCalc);
      if (target === CustomModelTarget.METAL) {
        return val / (coagProp.activeMetalPercent / 100);
      }
      return val;
    } else {
      return estimateBaselineDose(params, coagType);
    }
  };

  const chemicalSizing = useMemo(() => {
    const coagProp = COAGULANT_PROPERTIES[selectedCoagulant];
    const corrProp = CORRECTION_PROPERTIES[selectedCorrection];
    const metalFactor = coagProp.activeMetalPercent / 100;

    const doseAvg = getDoseForParams(avgParams, selectedCoagulant);
    const doseP99 = getDoseForParams(p99Params, selectedCoagulant);

    const alkConsAvg = doseAvg * coagProp.alkalinityConsumption;
    const corrDoseAvg = Math.max(0, alkConsAvg / Math.abs(corrProp.alkImpact));
    const corrDoseP99 = Math.max(0, (doseP99 * coagProp.alkalinityConsumption) / Math.abs(corrProp.alkImpact));
    
    const coagPump = (doseP99 * flowRate) / (coagProp.density * 1000);
    const coagStorage = (doseAvg * flowRate * 24 * storageDays) / (coagProp.density * 1000000);

    let corrPump = (corrDoseP99 * flowRate) / (corrProp.density * 1000);
    let corrStorage = (corrDoseAvg * flowRate * 24 * storageDays) / (corrProp.density * 1000000);

    if (selectedCorrection === CorrectionChemical.LIME) {
      corrPump = (corrDoseP99 * flowRate) / (limeSlurryStrength * 10 * (limePurity/100));
      corrStorage = (corrDoseAvg * flowRate * 24 * storageDays) / (1000 * (limePurity/100));
    }

    const activeMetalDose = doseAvg * metalFactor;
    const metalContribution = activeMetalDose * coagProp.kFactor;
    const ssContribution = avgParams.turbidity * 1.5;
    const organicContribution = avgParams.colour * 0.2;
    const sRateAvg = metalContribution + ssContribution + organicContribution;

    const dailySludgeM3 = (sRateAvg * flowRate * 24) / (sludgeDSPercent * 10000);
    const yearlyCoag = ((doseAvg * flowRate * 24 * 365) / 1000000) * (coagUnitPrices[selectedCoagulant] || 0);
    const yearlyCorr = ((corrDoseAvg * flowRate * 24 * 365) / 1000000) * (corrUnitPrices[selectedCorrection] || 0);
    
    const tankersPerDay = dailySludgeM3 / (sludgeTankerCapacity || 20);
    const dailyTransportCost = Math.ceil(tankersPerDay) * sludgeDistance * sludgeTransportRate;
    const dailySludgeDisposalCost = dailySludgeM3 * sludgeDisposalPrice;
    const yearlySludge = (dailyTransportCost + dailySludgeDisposalCost) * 365;

    return {
      coag: { doseAvg, doseP99, pump: coagPump, storage: coagStorage, kFactor: coagProp.kFactor, metalName: coagProp.activeMetalName },
      corr: { doseAvg: corrDoseAvg, doseP99: corrDoseP99, pump: corrPump, storage: corrStorage },
      sludge: { 
        rateAvg: sRateAvg, 
        massAvg: (sRateAvg * flowRate) / 1000, 
        volAvg: dailySludgeM3
      },
      opex: { yearlyCoag, yearlyCorr, yearlySludge, total: yearlyCoag + yearlyCorr + yearlySludge }
    };
  }, [avgParams, p99Params, flowRate, selectedCoagulant, selectedCorrection, storageDays, limeSlurryStrength, limePurity, sludgeDSPercent, coagUnitPrices, corrUnitPrices, sludgeDistance, sludgeTransportRate, sludgeTankerCapacity, sludgeDisposalPrice, calcMode, modelConfig]);

  const sludgeSensitivityData = useMemo(() => {
    const points = [];
    for (let ds = 0.5; ds <= 25; ds += 0.5) {
      points.push({
        ds: ds.toFixed(1),
        volume: parseFloat(((chemicalSizing.sludge.rateAvg * flowRate * 24) / (ds * 10000)).toFixed(2))
      });
    }
    return points;
  }, [chemicalSizing.sludge.rateAvg, flowRate]);

  const scenarioComparison = useMemo(() => {
    const corrProp = CORRECTION_PROPERTIES[selectedCorrection];
    return Object.values(CoagulantType).map((type) => {
      const coagProp = COAGULANT_PROPERTIES[type];
      const dose = getDoseForParams(avgParams, type);
      const alkCons = dose * coagProp.alkalinityConsumption;
      const corrDose = Math.max(0, alkCons / Math.abs(corrProp.alkImpact));
      const sRate = calculateSludgeTR189(dose * (coagProp.activeMetalPercent/100), avgParams.turbidity, avgParams.colour, coagProp.kFactor);
      const dailySludgeM3 = (sRate * flowRate * 24) / (sludgeDSPercent * 10000);
      const yc = ((dose * flowRate * 24 * 365) / 1000000) * (coagUnitPrices[type] || 0);
      const yr = ((corrDose * flowRate * 24 * 365) / 1000000) * (corrUnitPrices[selectedCorrection] || 0);
      const tankersPerDay = dailySludgeM3 / (sludgeTankerCapacity || 20);
      const ys = (Math.ceil(tankersPerDay) * sludgeDistance * sludgeTransportRate + dailySludgeM3 * sludgeDisposalPrice) * 365;
      return { 
        type, dose, total: yc + yr + ys, 
        pieData: [
          { name: 'Coag', value: yc, color: COLORS.coag },
          { name: 'pH', value: yr, color: COLORS.corr },
          { name: 'Sludge', value: ys, color: COLORS.sludge }
        ]
      };
    }).sort((a, b) => a.total - b.total);
  }, [avgParams, flowRate, selectedCorrection, sludgeDSPercent, coagUnitPrices, corrUnitPrices, sludgeDistance, sludgeTransportRate, sludgeTankerCapacity, sludgeDisposalPrice, calcMode, modelConfig]);

  const analytics = useMemo(() => {
    if (timeSeriesData.length === 0) return { chartData: [], correlation: null };
    const coagProp = COAGULANT_PROPERTIES[selectedCoagulant];
    const chartData = timeSeriesData.map(p => {
      const dose = getDoseForParams(p, selectedCoagulant);
      return { ...p, predictedCoagDose: parseFloat((globalDoseBasis === CustomModelTarget.METAL ? dose * (coagProp.activeMetalPercent/100) : dose).toFixed(2)) };
    });
    const correlations = parameterList.map(p => ({ id: p.id, label: p.label, r: Math.abs(calculatePearsonCorrelation(chartData.map(d => (d as any)[p.id] || 0), chartData.map(d => d.predictedCoagDose))) }));
    return { chartData, correlation: correlations.reduce((a, b) => a.r > b.r ? a : b) };
  }, [timeSeriesData, selectedCoagulant, globalDoseBasis, calcMode, modelConfig]);

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col font-sans text-yellow-500/80 antialiased">
      <header className="bg-slate-900 border-b border-slate-800 px-4 py-2 flex justify-between items-center sticky top-0 z-50 shadow-2xl">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center text-slate-950 shadow-lg shadow-yellow-500/20">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a2 2 0 00-1.96 1.414l-.722 2.167a2 2 0 01-2.677 1.258l-1.428-.571a2 2 0 00-2.427.643l-1.428 1.428a2 2 0 01-3.211-.131l-1.428-2.381a2 2 0 00-1.393-.84l-2.433-.243a2 2 0 01-1.782-1.782l-.243-2.433a2 2 0 00-.84-1.393l-2.381-1.428a2 2 0 01-.131-3.211l1.428-1.428a2 2 0 00.643-2.427l-.571-1.428a2 2 0 011.258-2.677l2.167-.722a2 2 0 001.414-1.96l.477-2.387z" /></svg>
          </div>
          <h1 className="text-sm font-black text-yellow-400 tracking-widest uppercase">AquaFlow Design Pro</h1>
        </div>
        <div className="flex gap-3">
          <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} />
          <button 
            onClick={() => setCalcMode(calcMode === CalculationMode.CUSTOM_MODEL ? CalculationMode.AI_OPTIMIZED : CalculationMode.CUSTOM_MODEL)}
            className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all shadow-lg ${calcMode === CalculationMode.CUSTOM_MODEL ? 'bg-yellow-500 text-slate-950 border-yellow-500 hover:bg-yellow-400' : 'bg-slate-800 text-yellow-500 border-slate-700 hover:bg-slate-700'}`}
          >
            Mode: {calcMode === CalculationMode.CUSTOM_MODEL ? 'Empirical' : 'Stoichiometric'}
          </button>
          <button onClick={() => fileInputRef.current?.click()} className="px-4 py-1.5 bg-slate-800 rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-700 hover:bg-slate-700 text-yellow-500 transition-all">Import Dataset</button>
        </div>
      </header>

      <main className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 max-w-[1700px] mx-auto w-full">
        <aside className="lg:col-span-3 space-y-4">
          <section className="bg-slate-900 p-4 rounded-3xl border border-slate-800 shadow-lg overflow-hidden">
            <h2 className="text-[10px] font-black text-yellow-400 uppercase tracking-widest mb-4 border-b border-slate-800 pb-2 flex items-center gap-2">
               <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full"></span> 1. Raw Water Matrix
            </h2>
            <table className="w-full text-[9px]">
              <thead>
                <tr className="text-slate-400 uppercase font-bold tracking-tight">
                  <th className="text-left pb-2">Parameter</th>
                  <th className="text-center pb-2">P5</th>
                  <th className="text-center pb-2">Avg</th>
                  <th className="text-center pb-2">P99</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 font-bold text-yellow-400">
                {parameterList.map(p => (
                  <tr key={p.id}>
                    <td className="py-1.5 text-slate-300 font-medium">{p.label}</td>
                    <td className="p-1">
                      <input type="number" step={p.step} className="w-full text-center py-1 bg-slate-950 border border-slate-800 rounded-lg text-yellow-400 font-bold outline-none" value={p5Params[p.id as keyof WaterQualityParams].toFixed(p.decimals)} onChange={(e) => setP5Params({...p5Params, [p.id]: parseFloat(e.target.value) || 0})} />
                    </td>
                    <td className="p-1">
                      <input type="number" step={p.step} className="w-full text-center py-1 bg-slate-950 border border-slate-800 rounded-lg text-yellow-400 font-bold outline-none" value={avgParams[p.id as keyof WaterQualityParams].toFixed(p.decimals)} onChange={(e) => setAvgParams({...avgParams, [p.id]: parseFloat(e.target.value) || 0})} />
                    </td>
                    <td className="p-1">
                      <input type="number" step={p.step} className="w-full text-center py-1 bg-slate-950 border border-slate-800 rounded-lg text-yellow-400 font-bold outline-none" value={p99Params[p.id as keyof WaterQualityParams].toFixed(p.decimals)} onChange={(e) => setP99Params({...p99Params, [p.id]: parseFloat(e.target.value) || 0})} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="bg-slate-900 p-4 rounded-3xl border border-slate-800 shadow-lg">
            <h2 className="text-[10px] font-black text-yellow-400 uppercase tracking-widest mb-4 border-b border-slate-800 pb-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full"></span> 2. Operational
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <InputField label="Flow" value={flowRate} onChange={setFlowRate} unit="m³/h" />
              <InputField label="Storage" value={storageDays} onChange={setStorageDays} unit="d" />
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wide">Primary Coagulant</label>
                <select value={selectedCoagulant} onChange={(e) => setSelectedCoagulant(e.target.value as CoagulantType)} className="w-full mt-1 p-2 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-black text-yellow-400 outline-none">
                  {Object.values(CoagulantType).map(v => <option key={v} value={v} className="bg-slate-900">{v}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-[10px] font-bold text-slate-300 uppercase tracking-wide">pH Correction</label>
                <select value={selectedCorrection} onChange={(e) => setSelectedCorrection(e.target.value as CorrectionChemical)} className="w-full mt-1 p-2 bg-slate-950 border border-slate-700 rounded-xl text-[11px] font-black text-yellow-400 outline-none">
                  {Object.values(CorrectionChemical).map(v => <option key={v} value={v} className="bg-slate-900">{v}</option>)}
                </select>
              </div>
              {selectedCorrection === CorrectionChemical.LIME && (
                <>
                  <InputField 
                    label="Lime Purity" 
                    value={limePurity} 
                    onChange={(v: number) => setLimePurity(Math.min(100, Math.max(90, v)))} 
                    unit="%" 
                    min={90} 
                    max={100} 
                    step={0.1} 
                  />
                  <InputField 
                    label="Slurry Conc" 
                    value={limeSlurryStrength} 
                    onChange={setLimeSlurryStrength} 
                    unit="%" 
                    step={0.5} 
                  />
                </>
              )}
            </div>
          </section>

          <section className="bg-slate-900 p-4 rounded-3xl border border-slate-800 shadow-lg">
            <h2 className="text-[10px] font-black text-yellow-400 uppercase tracking-widest mb-4 border-b border-slate-800 pb-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-yellow-400 rounded-full"></span> 3. Economic Registry
            </h2>
            
            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
              <div className="space-y-2">
                <h3 className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] border-l-2 border-slate-500 pl-2 mb-1">Coagulant Prices ($/t)</h3>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.values(CoagulantType).map(type => (
                    <div key={type} className="flex items-center justify-between gap-2">
                      <span className="text-[8px] font-bold text-slate-400 uppercase truncate max-w-[110px]">{type.replace('Poly Aluminium Chloride (PAC)', 'PAC').replace('Aluminium Chlorohydrate (ACH)', 'ACH')}</span>
                      <input 
                        type="number" 
                        value={coagUnitPrices[type]} 
                        onChange={(e) => setCoagUnitPrices({...coagUnitPrices, [type]: parseFloat(e.target.value) || 0})}
                        className="w-16 px-1.5 py-0.5 text-[10px] bg-slate-950 border border-slate-800 rounded text-yellow-400 font-bold outline-none focus:border-yellow-500 text-right"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] border-l-2 border-slate-500 pl-2 mb-1">pH Correction Prices ($/t)</h3>
                <div className="grid grid-cols-1 gap-1.5">
                  {Object.values(CorrectionChemical).map(type => (
                    <div key={type} className="flex items-center justify-between gap-2">
                      <span className="text-[8px] font-bold text-slate-400 uppercase truncate max-w-[110px]">{type.split(' (')[0]}</span>
                      <input 
                        type="number" 
                        value={corrUnitPrices[type]} 
                        onChange={(e) => setCorrUnitPrices({...corrUnitPrices, [type]: parseFloat(e.target.value) || 0})}
                        className="w-16 px-1.5 py-0.5 text-[10px] bg-slate-950 border border-slate-800 rounded text-yellow-400 font-bold outline-none focus:border-yellow-500 text-right"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-800/50">
                <h3 className="text-[9px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-1">Sludge & Logistics</h3>
                <div className="grid grid-cols-2 gap-2">
                  <InputField label="Disposal" value={sludgeDisposalPrice} onChange={setSludgeDisposalPrice} unit="$/m³" />
                  <InputField label="Transport" value={sludgeTransportRate} onChange={setSludgeTransportRate} unit="$/km" step={0.1} />
                  <InputField label="Distance" value={sludgeDistance} onChange={setSludgeDistance} unit="km" />
                  <InputField label="Tanker" value={sludgeTankerCapacity} onChange={setSludgeTankerCapacity} unit="m³" />
                </div>
              </div>
            </div>
          </section>

          <section className={`p-4 rounded-3xl border transition-all ${calcMode === CalculationMode.CUSTOM_MODEL ? 'bg-slate-900 border-yellow-500/30' : 'bg-slate-900/50 border-slate-800 opacity-60'}`}>
            <h2 className="text-[10px] font-black text-yellow-400 uppercase tracking-widest mb-4">4. Empirical Dose Model</h2>
            <div className="grid grid-cols-2 gap-3">
              <InputField label="DOC Coeff" value={modelConfig.docCoeff} onChange={(v: number) => setModelConfig({...modelConfig, docCoeff: v})} step={0.1} />
              <InputField label="Turb Coeff" value={modelConfig.turbCoeff} onChange={(v: number) => setModelConfig({...modelConfig, turbCoeff: v})} step={0.01} />
              <InputField label="Col Coeff" value={modelConfig.colourCoeff} onChange={(v: number) => setModelConfig({...modelConfig, colourCoeff: v})} step={0.01} />
              <InputField label="UV Coeff" value={modelConfig.uv254Coeff} onChange={(v: number) => setModelConfig({...modelConfig, uv254Coeff: v})} step={1} />
              <div className="col-span-2">
                 <InputField label="Constant" value={modelConfig.constant} onChange={(v: number) => setModelConfig({...modelConfig, constant: v})} step={0.1} />
              </div>
            </div>
          </section>
        </aside>

        <div className="lg:col-span-9 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="bg-slate-900 p-6 rounded-[40px] border border-slate-800 shadow-2xl">
              <div className="flex justify-between items-center mb-6">
                <h4 className="text-[12px] font-black text-yellow-400 uppercase tracking-widest">3. Predicted Dose Trends</h4>
                <button 
                  onClick={() => setGlobalDoseBasis(globalDoseBasis === CustomModelTarget.PRODUCT ? CustomModelTarget.METAL : CustomModelTarget.PRODUCT)}
                  className="px-3 py-1 bg-slate-800 rounded-full text-[9px] font-black uppercase text-yellow-500 border border-slate-700 hover:bg-slate-700 transition-colors"
                >
                  Basis: {globalDoseBasis === CustomModelTarget.PRODUCT ? 'Product' : 'Ion'}
                </button>
              </div>
              <div className="h-[280px]">
                {timeSeriesData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={analytics.chartData}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" />
                      <XAxis dataKey="date" hide />
                      <YAxis fontSize={10} axisLine={false} tickLine={false} tick={{fill: '#fbbf24'}} label={{ value: 'mg/L', angle: -90, position: 'insideLeft', fontSize: 10, fill: '#fbbf24' }} />
                      <Tooltip 
                        contentStyle={{backgroundColor: '#1e293b', border: 'none', borderRadius: '12px'}} 
                        itemStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold'}}
                        labelStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold', marginBottom: '4px'}}
                      />
                      <Area type="monotone" dataKey="predictedCoagDose" stroke="#fbbf24" strokeWidth={3} fill="#fbbf2422" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : <div className="h-full flex items-center justify-center border border-dashed border-slate-800 rounded-3xl opacity-50 text-[10px] uppercase font-black tracking-widest text-yellow-800">Timeline data required</div>}
              </div>
            </section>

            <section className="bg-slate-900 p-6 rounded-[40px] border border-slate-800 shadow-2xl">
              <h4 className="text-[12px] font-black text-yellow-400 uppercase tracking-widest mb-6">3. Sensitivity Analysis</h4>
              <div className="h-[280px]">
                {timeSeriesData.length > 0 && analytics.correlation ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: -20 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" />
                      <XAxis type="number" dataKey={analytics.correlation.id} fontSize={10} tick={{fill: '#fbbf24'}} label={{ value: analytics.correlation.label, position: 'insideBottom', offset: -5, fontSize: 10, fill: '#fbbf24' }} />
                      <YAxis type="number" dataKey="predictedCoagDose" fontSize={10} tick={{fill: '#fbbf24'}} label={{ value: 'Dose (mg/L)', angle: -90, position: 'insideLeft', fontSize: 10, fill: '#fbbf24' }} />
                      <Tooltip 
                        contentStyle={{backgroundColor: '#1e293b', border: 'none', borderRadius: '12px'}} 
                        itemStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold'}}
                        labelStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold'}}
                      />
                      <Scatter data={analytics.chartData} fill="#fbbf24" />
                    </ScatterChart>
                  </ResponsiveContainer>
                ) : <div className="h-full flex items-center justify-center border border-dashed border-slate-800 rounded-3xl opacity-50 text-[10px] uppercase font-black tracking-widest text-yellow-800">Sensitivity analysis required</div>}
              </div>
            </section>
          </div>

          {/* REDESIGNED SLUDGE MANAGEMENT SECTION */}
          <section className="bg-slate-900 p-6 lg:p-8 rounded-[40px] border border-slate-800 shadow-2xl overflow-hidden">
            <h3 className="text-[11px] font-black text-yellow-400 uppercase tracking-[0.3em] mb-6 border-b border-slate-800 pb-2">4. Sludge Management (WRc TR189)</h3>
            
            <div className="flex flex-col gap-8">
              {/* TOP ROW: Compact Output/Input Boxes */}
              <div className="flex flex-wrap items-end gap-3 lg:gap-4">
                <div className="flex-1 min-w-[140px] max-w-[180px] p-3 bg-slate-950/40 rounded-2xl border border-slate-800/60 shadow-inner">
                  <p className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mb-1">Avg Solids Yield</p>
                  <div className="flex items-baseline gap-1">
                    <p className="text-xl font-black text-yellow-400 leading-none">{chemicalSizing.sludge.rateAvg.toFixed(0)}</p>
                    <span className="text-[8px] font-bold text-slate-600 uppercase">kg/ML</span>
                  </div>
                </div>

                <div className="flex-1 min-w-[140px] max-w-[180px] p-3 bg-slate-950/40 rounded-2xl border border-slate-800/60 shadow-inner">
                  <p className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mb-1">Daily Volume</p>
                  <div className="flex items-baseline gap-1">
                    <p className="text-xl font-black text-yellow-400 leading-none">{chemicalSizing.sludge.volAvg.toFixed(1)}</p>
                    <span className="text-[8px] font-bold text-slate-600 uppercase">m³/d</span>
                  </div>
                </div>

                <div className="flex-1 min-w-[140px] max-w-[180px] p-3 bg-slate-950/40 rounded-2xl border border-slate-800/60 shadow-inner">
                  <p className="text-[8px] font-bold text-slate-500 uppercase tracking-widest mb-1">Mass Rate</p>
                  <div className="flex items-baseline gap-1">
                    <p className="text-xl font-black text-yellow-400 leading-none">{chemicalSizing.sludge.massAvg.toFixed(1)}</p>
                    <span className="text-[8px] font-bold text-slate-600 uppercase">kg/h</span>
                  </div>
                </div>

                {/* Dewatering Control Box */}
                <div className="flex-1 min-w-[160px] max-w-[200px] p-3 bg-slate-950/80 rounded-2xl border border-yellow-500/20 shadow-lg flex flex-col items-center">
                  <p className="text-[8px] font-black text-yellow-500/50 uppercase tracking-[0.2em] mb-2">Dewatering Target</p>
                  <div className="flex items-center gap-2">
                    <input 
                      type="number" 
                      step="0.1" 
                      value={sludgeDSPercent} 
                      onChange={(e) => setSludgeDSPercent(parseFloat(e.target.value) || 1.5)} 
                      className="bg-slate-900 border border-slate-700 rounded-lg text-lg font-black text-yellow-400 w-16 px-2 py-0.5 outline-none focus:border-yellow-500 text-center" 
                    />
                    <span className="text-[10px] font-black text-yellow-600 uppercase tracking-widest">% DS</span>
                  </div>
                </div>
              </div>

              {/* BOTTOM ROW: Sensitivity Chart */}
              <div className="w-full h-[220px] bg-slate-950/20 rounded-3xl p-4 border border-slate-800/40">
                <div className="flex justify-between items-center mb-3 px-2">
                  <p className="text-[9px] font-black text-slate-600 uppercase tracking-[0.2em]">Volume Optimization Sensitivity Curve</p>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sludgeSensitivityData} margin={{ top: 0, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#1e293b" />
                    <XAxis dataKey="ds" fontSize={8} tick={{fill: '#475569'}} />
                    <YAxis fontSize={8} tick={{fill: '#475569'}} />
                    <Tooltip 
                      contentStyle={{backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px', fontSize: '9px'}} 
                      itemStyle={{color: '#fbbf24', fontWeight: 'bold'}}
                      labelFormatter={(label) => `Solids: ${label}% DS`}
                      formatter={(v: number) => [`${v} m³/d`, 'Volume']}
                    />
                    <Area type="monotone" dataKey="volume" stroke="#fbbf24" fill="url(#sludgeGrad)" strokeWidth={1.5} />
                    <defs>
                      <linearGradient id="sludgeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.15}/>
                        <stop offset="95%" stopColor="#fbbf24" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="bg-yellow-500 p-8 rounded-[40px] shadow-2xl text-slate-950 flex justify-between items-center">
            <div>
              <h3 className="text-[11px] font-black uppercase tracking-widest opacity-60">Estimated Total Annual OPEX</h3>
              <p className="text-6xl font-black tracking-tighter">${(chemicalSizing.opex.total / 1000).toFixed(0)}k <span className="text-lg opacity-40">/ yr</span></p>
            </div>
            <span className="bg-slate-950 text-yellow-500 px-6 py-2 rounded-full text-[12px] font-black uppercase">Process Optimised</span>
          </section>

          <section className="space-y-4">
            <h3 className="text-sm font-black text-yellow-400 uppercase tracking-[0.3em] px-4">6. Scenario Benchmarking</h3>
            <div className="flex flex-wrap gap-4">
              {scenarioComparison.map((s, idx) => (
                <div key={s.type} className={`group bg-slate-900 rounded-[48px] p-8 border transition-all flex flex-col items-center w-full md:w-[calc(48%)] lg:w-[calc(32%)] ${s.type === selectedCoagulant ? 'ring-2 ring-yellow-500 border-yellow-500/40' : 'border-slate-800'}`}>
                  <div className="text-center mb-4 min-h-[60px] flex flex-col justify-center">
                    <h4 className="font-black text-yellow-400 text-[11px] uppercase group-hover:text-yellow-300 transition-colors leading-tight px-2">
                      {s.type}
                    </h4>
                    <p className="text-[10px] text-slate-400 font-bold uppercase group-hover:text-yellow-500/80 transition-colors mt-1">
                      Avg Dose: {s.dose.toFixed(1)} mg/L
                    </p>
                  </div>
                  <div className="h-[200px] w-full relative">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={s.pieData} innerRadius={65} outerRadius={90} paddingAngle={8} dataKey="value" stroke="none">
                          {s.pieData.map((e, i) => <Cell key={i} fill={e.color} />)}
                        </Pie>
                        <Tooltip 
                          contentStyle={{backgroundColor: '#1e293b', border: 'none', borderRadius: '12px'}} 
                          itemStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold'}}
                          labelStyle={{color: '#fbbf24', fontSize: '10px', fontWeight: 'bold'}}
                          formatter={(value: number) => `$${Math.round(value).toLocaleString()}`}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-[10px] font-black text-slate-500 uppercase">Annual OPEX</span>
                      <span className="text-xl font-black text-yellow-400 group-hover:scale-110 transition-transform">${(s.total/1000).toFixed(0)}k</span>
                      <span className="text-[8px] font-bold text-slate-600 uppercase">/ yr</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      <footer className="bg-slate-950 text-slate-500 px-8 py-4 flex justify-between items-center text-[10px] font-black uppercase tracking-widest border-t border-slate-900">
        <span>AquaFlow Engineering Design Suite</span>
        <div className="flex gap-8">
          <span>Process Standard: WRc TR189</span>
          <span className="text-yellow-400/50">System Verified</span>
        </div>
      </footer>
    </div>
  );
};

export default App;