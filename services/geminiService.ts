
import { GoogleGenAI, Type } from "@google/genai";
import { RawWaterData, CoagulantType, CorrectionChemical } from "../types";

export async function optimizeWaterTreatment(
  rawWater: RawWaterData,
  coagulant: CoagulantType,
  targetPh: number,
  correctionChem: CorrectionChemical
) {
  // Always initialize GoogleGenAI inside the function right before making an API call to ensure use of latest API key
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const prompt = `
    Act as a professional water process engineer specializing in coagulation-flocculation. 
    Use the following Coagulant Dose Model to analyze the water:
    
    1. MODEL BASIS: 
       - Calculate Specific UV Absorbance (SUVA) = (UV₂₅₄ / DOC) * 100 in units L/(mg·m).
       - If SUVA > 4 L/(mg·m) (Humic): High removal potential. Target 1.0-1.5 mg Metal / mg DOC.
       - If SUVA 2-4 L/(mg·m) (Mixed): Moderate potential. Target 0.7-1.0 mg Metal / mg DOC.
       - If SUVA < 2 L/(mg·m) (Non-humic): Low potential. Target 0.4-0.6 mg Metal / mg DOC.
    
    2. DATA INPUTS:
       - Plant Flow Rate: ${rawWater.flowRate} m³/h
       - Average Quality: DOC=${rawWater.average.doc} mg/L, UV₂₅₄=${rawWater.average.uv254} cm⁻¹, Colour=${rawWater.average.colour} Pt-Co, Turbidity=${rawWater.average.turbidity} NTU, Alkalinity=${rawWater.average.alkalinity} mg/L as CaCO₃, pH=${rawWater.average.ph}
       - 99%ile Peak Quality: DOC=${rawWater.p99.doc} mg/L, UV₂₅₄=${rawWater.p99.uv254} cm⁻¹, Colour=${rawWater.p99.colour} Pt-Co, Turbidity=${rawWater.p99.turbidity} NTU, Alkalinity=${rawWater.p99.alkalinity} mg/L as CaCO₃, pH=${rawWater.p99.ph}
    
    3. TASKS:
       - Calculate the optimum COMMERCIAL PRODUCT dose (mg/L) for both Average and 99%ile conditions to maximize NOM/DOC removal.
       - Calculate the correction chemical dose (mg/L of commercial product) required to achieve the target coagulation pH of ${targetPh}, accounting for alkalinity consumed by the coagulant addition.
       - Estimate expected percentage DOC removal based on SUVA analysis.
    
    Respond strictly in JSON format.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          optimumDoseAvg: { type: Type.NUMBER, description: "Optimum commercial coagulant dose in mg/L" },
          optimumDoseP99: { type: Type.NUMBER, description: "Optimum commercial coagulant dose in mg/L" },
          correctionDoseAvg: { type: Type.NUMBER, description: "Required correction chemical dose in mg/L" },
          correctionDoseP99: { type: Type.NUMBER, description: "Required correction chemical dose in mg/L" },
          docRemovalAvg: { type: Type.NUMBER, description: "Estimated % DOC removal" },
          docRemovalP99: { type: Type.NUMBER, description: "Estimated % DOC removal" },
          reasoning: { type: Type.STRING, description: "Engineering justification for calculated doses" }
        },
        required: ["optimumDoseAvg", "optimumDoseP99", "correctionDoseAvg", "correctionDoseP99", "docRemovalAvg", "docRemovalP99", "reasoning"]
      }
    }
  });

  return JSON.parse(response.text);
}
