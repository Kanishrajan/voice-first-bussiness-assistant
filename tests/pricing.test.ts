import { describe, expect, it } from 'vitest';
import {
  calculateCostBreakdown,
  calculatePricingRecommendation,
  calculateSupplierPriceImpact,
} from '../src/server/services/pricing.ts';
import { productSchema, costCalculationSchema } from '../src/validators/schemas.ts';

describe('VoiceFirst Decimal-Safe Cost & Pricing Engine', () => {
  it('computes accurate batch and unit production costs in INR', () => {
    const result = calculateCostBreakdown({
      rawMaterialCost: 5500.5,
      labourCost: 2200,
      packagingCost: 500.25,
      transportationCost: 400.25,
      otherExpenses: 200,
      batchQuantity: 10,
    });

    expect(result.totalBatchCost).toBe(8801);
    expect(result.unitCost).toBe(880.1);
  });

  it('computes markup-based selling price accurately', () => {
    const pricing = calculatePricingRecommendation({
      unitCost: 250,
      batchQuantity: 20,
      method: 'markup',
      markupPercent: 40,
    });

    expect(pricing.suggestedSellingPrice).toBe(350);
    expect(pricing.expectedProfitPerUnit).toBe(100);
    expect(pricing.effectiveMarkupPercent).toBe(40);
    expect(pricing.effectiveMarginPercent).toBeCloseTo(28.57, 2);
  });

  it('computes target-margin selling price accurately', () => {
    const pricing = calculatePricingRecommendation({
      unitCost: 945,
      batchQuantity: 10,
      method: 'target_margin',
      targetMarginPercent: 35,
    });

    expect(pricing.suggestedSellingPrice).toBe(1453.85);
    expect(pricing.expectedProfitPerUnit).toBe(508.85);
    expect(pricing.effectiveMarginPercent).toBeCloseTo(35, 1);
  });

  it('calculates supplier price increase impact without altering live price silently', () => {
    const impact = calculateSupplierPriceImpact({
      oldMaterialPrice: 640,
      newMaterialPrice: 695,
      materialQuantityPerBatch: 12,
      otherBatchCosts: 3000,
      batchQuantity: 10,
      currentSellingPrice: 1380,
      targetMarginPercent: 35,
    });

    expect(impact.priceDifference).toBe(55);
    expect(impact.percentageChange).toBeCloseTo(8.59, 2);
    expect(impact.newUnitCost).toBeGreaterThan(impact.previousUnitCost);
    expect(impact.profitImpactPerUnit).toBeLessThan(0);
    expect(impact.suggestedNewSellingPrice).toBeGreaterThan(1380);
  });

  it('rejects negative costs and zero batch quantities via Zod validation', () => {
    expect(
      productSchema.safeParse({ name: 'Brass Lamp', unitCost: -10, sellingPrice: 100 }).success,
    ).toBe(false);

    expect(
      costCalculationSchema.safeParse({
        productId: '66666666-6666-4666-8666-666666666601',
        batchQuantity: 0,
        rawMaterialCost: 100,
        labourCost: 50,
        packagingCost: 10,
        transportationCost: 10,
        otherExpenses: 0,
      }).success,
    ).toBe(false);
  });
});
