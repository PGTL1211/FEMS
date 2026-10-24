// Standard reference unit weights (kg) for common hardware materials if not configured in database
const STANDARD_REFERENCE_WEIGHTS: Record<string, number> = {
  "PLC-40": 0.85,
  "PLACON-40": 0.85,
  "PLC-80": 1.40,
  "PLACON-80": 1.40,
  "A1-40": 0.18,
  "GPA40": 0.18,
  "A1-80": 0.32,
  "GPA80": 0.32,
  "B2-40": 0.20,
  "GPB40": 0.20,
  "B2-80": 0.35,
  "GPB80": 0.35,
  "PJ1": 0.28,
  "P100": 0.45,
  "PJ14": 0.32,
  "PJ15": 0.35,
  "PJ16": 0.36,
  "PJ18": 0.38,
  "PJ2": 0.30,
  "PJ3": 0.34,
  "PJ4": 0.32,
  "PJ5": 0.30,
  "PJ7": 0.32,
  "PJ8": 0.34,
  "SS-PIPE": 1.25,
  "SS-PIPE-28": 1.25,
  "PU-6X2-SL": 2.10,
  "PU-6X2-F": 1.85,
  "PU-3-S": 0.45,
  "PU-3-SL": 0.52,
  "END-CAP": 0.02,
  "END-CAP-28": 0.02,
};

/**
 * Returns unit weight in kg for any material record or PO line item.
 * Evaluates explicit unit_weight_kg, embedded description tag, or standard hardware weight catalog.
 */
export function getMaterialUnitWeight(m: any): number {
  if (!m) return 0.5;

  if (m.unit_weight_kg != null && !isNaN(Number(m.unit_weight_kg)) && Number(m.unit_weight_kg) > 0) {
    return Number(m.unit_weight_kg);
  }

  if (m.description) {
    const match = String(m.description).match(/weight[:\s=]+([0-9]+(?:\.[0-9]+)?)/i);
    if (match && match[1]) {
      const parsed = parseFloat(match[1]);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
  }

  const mCode = (m.code || "").trim().toUpperCase();
  if (mCode && STANDARD_REFERENCE_WEIGHTS[mCode] != null) {
    return STANDARD_REFERENCE_WEIGHTS[mCode];
  }

  const mName = (m.name || m.material_name || "").trim().toUpperCase();
  for (const [code, weight] of Object.entries(STANDARD_REFERENCE_WEIGHTS)) {
    if (mName.includes(code)) return weight;
  }

  return 0.5;
}

/**
 * Dynamic Standard Weight Formatter (Strictly Whole Integer without decimals):
 * - Small entry (< 1,000 kg): Unit is 'kg' (e.g. 24 kg, 663 kg, -15 kg)
 * - Large entry (>= 1,000 kg): Unit is 'Ton' rounded to whole number with NO decimals (e.g. 26 Ton, -2 Ton)
 */
export function formatSmartWeight(weightKg: number): {
  value: string;
  unit: string;
  fullStr: string;
  exactKgStr: string;
} {
  const w = Number(weightKg) || 0;
  const absW = Math.abs(w);
  const roundedKg = Math.round(w);
  const exactKgStr = `${roundedKg.toLocaleString()} kg`;

  if (absW < 1000) {
    const valStr = roundedKg.toLocaleString();
    return {
      value: valStr,
      unit: "kg",
      fullStr: `${valStr} kg`,
      exactKgStr,
    };
  }

  const isNeg = w < 0;
  const roundedTon = Math.round(absW / 1000) * (isNeg ? -1 : 1);
  const tonStr = roundedTon.toLocaleString();
  return {
    value: tonStr,
    unit: "Ton",
    fullStr: `${tonStr} Ton`,
    exactKgStr,
  };
}
