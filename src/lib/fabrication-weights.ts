// FABRICATION WEIGHTS, BOM TEMPLATES & TOLERANCE VERIFICATION ENGINE

export interface BomMaterialItem {
  material_id: string;
  material_name?: string;
  uom?: string;
  unit_weight_kg: number;
  required_qty_per_product: number;
  total_quantity?: number;
  total_weight_kg?: number;
}

export interface WeightAuditResult {
  expectedBomWeightKg: number;
  actualWeightKg: number;
  varianceKg: number;
  variancePct: number;
  tolerancePct: number;
  minAllowedKg: number;
  maxAllowedKg: number;
  isAlert: boolean;
  status: "pass" | "overweight" | "underweight";
  statusText: string;
}

// Pre-defined standard BOM recipes matched dynamically against database materials by code/name
export interface BomTemplateMaterial {
  codes: string[];
  nameHint: string;
  required: number;
}

export const STANDARD_PRODUCT_BOM_TEMPLATES: Record<string, { desc: string; approxUnitWeightKg: number; materials: BomTemplateMaterial[] }> = {
  "Trolley": {
    desc: "Heavy Duty Material Handling & Kitting Trolley with 6x2 Castors",
    approxUnitWeightKg: 25.54,
    materials: [
      { codes: ["SS-PIPE", "SS-PIPE-28"], nameHint: "SS PIPE", required: 12 },
      { codes: ["PU-6X2-SL", "WHL-6X2-SL"], nameHint: "6X2 PU WHEEL SWIVEL LOCK", required: 2 },
      { codes: ["PU-6X2-F", "WHL-6X2-FX"], nameHint: "6X2 PU WHEEL FIXED", required: 2 },
      { codes: ["PJ1"], nameHint: "PJ1", required: 4 },
      { codes: ["PJ2"], nameHint: "PJ2 JOINT", required: 4 },
      { codes: ["END-CAP", "END-CAP-28"], nameHint: "END CAP", required: 8 },
    ]
  },
  "Table": {
    desc: "Standard Worktable / ESD Assembly Bench with Leveling Base",
    approxUnitWeightKg: 25.08,
    materials: [
      { codes: ["SS-PIPE", "SS-PIPE-28"], nameHint: "SS PIPE", required: 16 },
      { codes: ["PJ1"], nameHint: "PJ1", required: 8 },
      { codes: ["PJ2"], nameHint: "PJ2 JOINT", required: 6 },
      { codes: ["A1-40", "GPA40"], nameHint: "40 TYPE A1 JOINT", required: 4 },
      { codes: ["END-CAP", "END-CAP-28"], nameHint: "END CAP", required: 8 },
    ]
  },
  "Rack": {
    desc: "FIFO Gravity Flow Rack with 40 Type Placon Rollers",
    approxUnitWeightKg: 42.68,
    materials: [
      { codes: ["SS-PIPE", "SS-PIPE-28"], nameHint: "SS PIPE", required: 24 },
      { codes: ["PLC-40", "PLACON-40"], nameHint: "40 TYPE PLACON ROLLER", required: 8 },
      { codes: ["PJ1"], nameHint: "PJ1", required: 12 },
      { codes: ["PJ3"], nameHint: "PJ3 JOINT", required: 6 },
      { codes: ["END-CAP", "END-CAP-28"], nameHint: "END CAP", required: 12 },
    ]
  },
  "Stand": {
    desc: "Ergonomic Display & Mobile Inspection Stand",
    approxUnitWeightKg: 15.84,
    materials: [
      { codes: ["SS-PIPE", "SS-PIPE-28"], nameHint: "SS PIPE", required: 8 },
      { codes: ["PJ1"], nameHint: "PJ1", required: 4 },
      { codes: ["PJ4"], nameHint: "PJ4 JOINT", required: 4 },
      { codes: ["PU-3-SL", "WHL-3X1-SL"], nameHint: "3x1.25 PU WHEEL SWIVEL LOCK", required: 4 },
      { codes: ["END-CAP", "END-CAP-28"], nameHint: "END CAP", required: 4 },
    ]
  }
};

export function resolveBomTemplateMaterial<
  T extends { id?: string | null; material_id?: string | null; code?: string | null; name?: string | null }
>(
  tplItem: BomTemplateMaterial,
  materialsList: T[],
): T | undefined {
  const upperCodes = tplItem.codes.map((c) => c.toUpperCase());
  const byCode = materialsList.find((m) => upperCodes.includes((m.code || "").trim().toUpperCase()));
  if (byCode) return byCode;
  const hint = tplItem.nameHint.toUpperCase();
  return materialsList.find((m) => (m.name || "").trim().toUpperCase() === hint || (m.name || "").toUpperCase().includes(hint));
}

export const STORAGE_KEY_TOLERANCE_PCT = "fems_fabrication_weight_tolerance_pct_v1";
export const DEFAULT_TOLERANCE_PCT = 10; // Default +/- 10%

export function getSavedTolerancePct(): number {
  if (typeof window === "undefined") return DEFAULT_TOLERANCE_PCT;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_TOLERANCE_PCT);
    if (saved) {
      const val = Number(saved);
      if (!isNaN(val) && val > 0 && val <= 50) return val;
    }
  } catch (e) {
    console.warn("Could not read tolerance pct", e);
  }
  return DEFAULT_TOLERANCE_PCT;
}

export function saveTolerancePct(pct: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_TOLERANCE_PCT, String(pct));
  } catch (e) {
    console.warn("Could not save tolerance pct", e);
  }
}

// Evaluate BOM expected weight vs actual physical scale weight
export function evaluateWeightTolerance(
  expectedBomWeightKg: number,
  actualWeightKg: number,
  tolerancePct: number = DEFAULT_TOLERANCE_PCT
): WeightAuditResult {
  const exp = Math.max(0, Number(expectedBomWeightKg || 0));
  const act = Math.max(0, Number(actualWeightKg || 0));
  const tol = Math.max(1, Number(tolerancePct || DEFAULT_TOLERANCE_PCT));

  const minAllowed = Number((exp * (1 - tol / 100)).toFixed(2));
  const maxAllowed = Number((exp * (1 + tol / 100)).toFixed(2));
  const varianceKg = Number((act - exp).toFixed(2));
  const variancePct = exp > 0 ? Number(((varianceKg / exp) * 100).toFixed(2)) : 0;

  let isAlert = false;
  let status: "pass" | "overweight" | "underweight" = "pass";
  let statusText = "Within Allowed Tolerance";

  if (exp > 0 && act > 0) {
    if (act > maxAllowed) {
      isAlert = true;
      status = "overweight";
      statusText = `Overweight Alert (+${variancePct}%)`;
    } else if (act < minAllowed) {
      isAlert = true;
      status = "underweight";
      statusText = `Underweight Alert (${variancePct}%)`;
    } else {
      status = "pass";
      statusText = `Verified (±${tol}%)`;
    }
  }

  return {
    expectedBomWeightKg: exp,
    actualWeightKg: act,
    varianceKg,
    variancePct,
    tolerancePct: tol,
    minAllowedKg: minAllowed,
    maxAllowedKg: maxAllowed,
    isAlert,
    status,
    statusText,
  };
}
