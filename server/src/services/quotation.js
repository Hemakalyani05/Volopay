import crypto from 'node:crypto';

export function calculateTotals(items, discountType = 'percent', discountValue = 0, taxRate = 0) {
  if (!Array.isArray(items) || items.length === 0) throw new Error('Add at least one quotation item.');
  const normalized = items.map((item) => {
    const description = String(item.description || '').trim();
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price ?? item.unitPrice);
    if (!description || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error('Each item needs a description, positive quantity and non-negative price.');
    }
    return { description, quantity, unit_price: unitPrice, amount: Number((quantity * unitPrice).toFixed(2)) };
  });
  const subtotal = normalized.reduce((sum, item) => sum + item.amount, 0);
  const discount = discountType === 'fixed' ? Number(discountValue) : subtotal * Number(discountValue) / 100;
  if (!Number.isFinite(discount) || discount < 0 || discount > subtotal) throw new Error('Discount must be between zero and the subtotal.');
  const taxable = subtotal - discount;
  const taxAmount = taxable * Number(taxRate) / 100;
  if (!Number.isFinite(taxAmount) || taxAmount < 0 || Number(taxRate) > 100) throw new Error('Tax rate must be between 0 and 100.');
  return { items: normalized, subtotal: +subtotal.toFixed(2), discount_type: discountType, discount_value: Number(discountValue), tax_rate: Number(taxRate), tax_amount: +taxAmount.toFixed(2), total: +(taxable + taxAmount).toFixed(2) };
}

export function publicToken() { return crypto.randomBytes(24).toString('hex'); }
export function quoteNumber() { return `QF-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`; }
