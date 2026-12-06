export interface CurrencyOption {
  code: string;
  label: string;
  symbol: string;
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', label: 'US Dollar ($)', symbol: '$' },
  { code: 'EUR', label: 'Euro (€)', symbol: '€' },
  { code: 'GBP', label: 'British Pound (£)', symbol: '£' },
  { code: 'MAD', label: 'Moroccan Dirham (MAD)', symbol: 'MAD' },
  { code: 'AED', label: 'UAE Dirham (AED)', symbol: 'AED' },
  { code: 'SAR', label: 'Saudi Riyal (SAR)', symbol: 'SAR' },
  { code: 'CAD', label: 'Canadian Dollar (CA$)', symbol: 'CA$' },
  { code: 'AUD', label: 'Australian Dollar (A$)', symbol: 'A$' },
  { code: 'CHF', label: 'Swiss Franc (CHF)', symbol: 'CHF' },
  { code: 'JPY', label: 'Japanese Yen (¥)', symbol: '¥' },
];

export function formatPrice(amount: number | string, currencyCode = 'USD'): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? num : 0;
  const code = /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : 'USD';

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).format(safeNum);
  } catch {
    return `$${safeNum.toFixed(2)}`;
  }
}

export function getCurrencySymbol(currencyCode = 'USD'): string {
  return SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode)?.symbol || currencyCode;
}
