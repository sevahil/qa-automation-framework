const toCents = (value: number): number => Math.round(value * 100);

const fromCents = (cents: number): number => cents / 100;

export const parsePrice = (text: string): number => {
  const cleaned = text.replace(/[^0-9.]/g, '');
  const value = Number.parseFloat(cleaned);
  if (Number.isNaN(value)) {
    throw new Error(`Cannot parse price from "${text}"`);
  }
  return value;
};

export const sumPrices = (prices: number[]): number =>
  fromCents(prices.reduce((acc, price) => acc + toCents(price), 0));

export const tax = (subtotal: number, rate: number): number =>
  Math.round(toCents(subtotal) * rate) / 100;

export const total = (subtotal: number, taxAmount: number): number =>
  fromCents(toCents(subtotal) + toCents(taxAmount));
