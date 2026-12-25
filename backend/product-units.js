/** Quantity is an integer count of sale units: 3 kg means three kilograms. */
export const saleUnits = ['عدد', 'کیلو'];
export function saleUnit(value) {
  return /^(کیلو|کیلوگرم|kg)$/i.test(String(value ?? '').trim()) ? 'کیلو' : 'عدد';
}
export function unitWeight(unit, packagedWeight = 0.5) {
  return saleUnit(unit) === 'کیلو' ? 1 : Number(packagedWeight || 0.5);
}
