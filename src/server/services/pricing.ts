/**
 * Decimal-safe monetary calculation engine for VoiceFirst (INR).
 * Uses integer paise arithmetic (1 INR = 100 paise) to avoid floating-point drift.
 */

export function toPaise(amount: number | string): number {
  const numeric = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(numeric) || numeric < 0) {
    throw new Error('Monetary amounts must be non-negative finite numbers.');
  }
  return Math.round(numeric * 100);
}

export function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatInr(amount: number | string): string {
  const value = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(value)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export interface CostInputs {
  rawMaterialCost: number;
  labourCost: number;
  packagingCost: number;
  transportationCost: number;
  otherExpenses: number;
  batchQuantity: number;
}

export interface CostBreakdownResult {
  rawMaterialCost: number;
  labourCost: number;
  packagingCost: number;
  transportationCost: number;
  otherExpenses: number;
  batchQuantity: number;
  totalBatchCost: number;
  unitCost: number;
}

export function calculateCostBreakdown(input: CostInputs): CostBreakdownResult {
  if (!Number.isInteger(input.batchQuantity) || input.batchQuantity <= 0) {
    throw new Error('Batch quantity must be a positive whole number.');
  }

  const rawPaise = toPaise(input.rawMaterialCost);
  const labourPaise = toPaise(input.labourCost);
  const packagingPaise = toPaise(input.packagingCost);
  const transportPaise = toPaise(input.transportationCost);
  const otherPaise = toPaise(input.otherExpenses);

  const totalBatchPaise =
    rawPaise + labourPaise + packagingPaise + transportPaise + otherPaise;
  const unitPaise = Math.round(totalBatchPaise / input.batchQuantity);

  return {
    rawMaterialCost: fromPaise(rawPaise),
    labourCost: fromPaise(labourPaise),
    packagingCost: fromPaise(packagingPaise),
    transportationCost: fromPaise(transportPaise),
    otherExpenses: fromPaise(otherPaise),
    batchQuantity: input.batchQuantity,
    totalBatchCost: fromPaise(totalBatchPaise),
    unitCost: fromPaise(unitPaise),
  };
}

export interface PricingCalculationInput {
  unitCost: number;
  batchQuantity?: number;
  method: 'markup' | 'target_margin';
  markupPercent?: number;
  targetMarginPercent?: number;
}

export interface PricingCalculationResult {
  method: 'markup' | 'target_margin';
  unitCost: number;
  suggestedSellingPrice: number;
  expectedProfitPerUnit: number;
  effectiveMarginPercent: number;
  effectiveMarkupPercent: number;
  totalBatchCost: number;
  projectedBatchRevenue: number;
  projectedBatchProfit: number;
}

export function calculatePricingRecommendation(
  input: PricingCalculationInput,
): PricingCalculationResult {
  const unitCostPaise = toPaise(input.unitCost);
  const qty = input.batchQuantity && input.batchQuantity > 0 ? input.batchQuantity : 1;

  let sellingPaise: number;
  if (input.method === 'markup') {
    const markup = input.markupPercent ?? 35;
    if (!Number.isFinite(markup) || markup < 0) {
      throw new Error('Markup percentage must be non-negative.');
    }
    sellingPaise = Math.round(unitCostPaise * (1 + markup / 100));
  } else {
    const targetMargin = input.targetMarginPercent ?? 30;
    if (!Number.isFinite(targetMargin) || targetMargin < 0 || targetMargin >= 95) {
      throw new Error('Target profit margin must be between 0% and 94.9%.');
    }
    sellingPaise = Math.round(unitCostPaise / (1 - targetMargin / 100));
  }

  const profitPaise = sellingPaise - unitCostPaise;
  const effectiveMarginPercent =
    sellingPaise > 0 ? Math.round((profitPaise / sellingPaise) * 10000) / 100 : 0;
  const effectiveMarkupPercent =
    unitCostPaise > 0 ? Math.round((profitPaise / unitCostPaise) * 10000) / 100 : 0;

  return {
    method: input.method,
    unitCost: fromPaise(unitCostPaise),
    suggestedSellingPrice: fromPaise(sellingPaise),
    expectedProfitPerUnit: fromPaise(profitPaise),
    effectiveMarginPercent,
    effectiveMarkupPercent,
    totalBatchCost: fromPaise(unitCostPaise * qty),
    projectedBatchRevenue: fromPaise(sellingPaise * qty),
    projectedBatchProfit: fromPaise(profitPaise * qty),
  };
}

export interface SupplierImpactInput {
  oldMaterialPrice: number;
  newMaterialPrice: number;
  materialQuantityPerBatch: number;
  otherBatchCosts: number;
  batchQuantity: number;
  currentSellingPrice: number;
  targetMarginPercent?: number;
}

export interface SupplierImpactResult {
  priceDifference: number;
  percentageChange: number;
  previousUnitCost: number;
  newUnitCost: number;
  unitCostDelta: number;
  previousProfitPerUnit: number;
  newProfitPerUnit: number;
  profitImpactPerUnit: number;
  suggestedNewSellingPrice: number;
}

export function calculateSupplierPriceImpact(
  input: SupplierImpactInput,
): SupplierImpactResult {
  const oldPricePaise = toPaise(input.oldMaterialPrice);
  const newPricePaise = toPaise(input.newMaterialPrice);
  const diffPaise = newPricePaise - oldPricePaise;
  const percentageChange =
    oldPricePaise > 0 ? Math.round((diffPaise / oldPricePaise) * 10000) / 100 : 0;

  const oldMatBatchPaise = Math.round(oldPricePaise * input.materialQuantityPerBatch);
  const newMatBatchPaise = Math.round(newPricePaise * input.materialQuantityPerBatch);
  const otherPaise = toPaise(input.otherBatchCosts);
  const qty = Math.max(1, Math.round(input.batchQuantity));

  const prevUnitPaise = Math.round((oldMatBatchPaise + otherPaise) / qty);
  const newUnitPaise = Math.round((newMatBatchPaise + otherPaise) / qty);
  const sellingPaise = toPaise(input.currentSellingPrice);

  const prevProfitPaise = sellingPaise - prevUnitPaise;
  const newProfitPaise = sellingPaise - newUnitPaise;

  const targetMargin = input.targetMarginPercent ?? (
    sellingPaise > 0 ? Math.min(80, Math.max(15, ((sellingPaise - prevUnitPaise) / sellingPaise) * 100)) : 30
  );
  const suggestedNewSelling = calculatePricingRecommendation({
    unitCost: fromPaise(newUnitPaise),
    method: 'target_margin',
    targetMarginPercent: targetMargin,
  }).suggestedSellingPrice;

  return {
    priceDifference: fromPaise(diffPaise),
    percentageChange,
    previousUnitCost: fromPaise(prevUnitPaise),
    newUnitCost: fromPaise(newUnitPaise),
    unitCostDelta: fromPaise(newUnitPaise - prevUnitPaise),
    previousProfitPerUnit: fromPaise(prevProfitPaise),
    newProfitPerUnit: fromPaise(newProfitPaise),
    profitImpactPerUnit: fromPaise(newProfitPaise - prevProfitPaise),
    suggestedNewSellingPrice: suggestedNewSelling,
  };
}
