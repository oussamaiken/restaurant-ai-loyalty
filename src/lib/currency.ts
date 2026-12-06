export interface CurrencyOption {
  code: string;
  label: string;
  symbol: string;
  position?: 'prefix' | 'suffix';
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', label: 'US Dollar ($)', symbol: '$', position: 'prefix' },
  { code: 'EUR', label: 'Euro (€)', symbol: '€', position: 'prefix' },
  { code: 'GBP', label: 'British Pound (£)', symbol: '£', position: 'prefix' },
  { code: 'MAD', label: 'Moroccan Dirham (MAD)', symbol: 'MAD', position: 'suffix' },
  { code: 'AED', label: 'UAE Dirham (AED)', symbol: 'AED', position: 'suffix' },
  { code: 'SAR', label: 'Saudi Riyal (SAR)', symbol: 'SAR', position: 'suffix' },
  { code: 'QAR', label: 'Qatari Riyal (QAR)', symbol: 'QAR', position: 'suffix' },
  { code: 'KWD', label: 'Kuwaiti Dinar (KWD)', symbol: 'KWD', position: 'suffix' },
  { code: 'EGP', label: 'Egyptian Pound (EGP)', symbol: 'EGP', position: 'suffix' },
  { code: 'TND', label: 'Tunisian Dinar (TND)', symbol: 'TND', position: 'suffix' },
  { code: 'DZD', label: 'Algerian Dinar (DZD)', symbol: 'DZD', position: 'suffix' },
  { code: 'TRY', label: 'Turkish Lira (₺)', symbol: '₺', position: 'prefix' },
  { code: 'CAD', label: 'Canadian Dollar (CA$)', symbol: 'CA$', position: 'prefix' },
  { code: 'AUD', label: 'Australian Dollar (A$)', symbol: 'A$', position: 'prefix' },
  { code: 'CHF', label: 'Swiss Franc (CHF)', symbol: 'CHF', position: 'suffix' },
  { code: 'HUF', label: 'Hungarian Forint (Ft)', symbol: 'Ft', position: 'suffix' },
  { code: 'JPY', label: 'Japanese Yen (¥)', symbol: '¥', position: 'prefix' },
  { code: 'INR', label: 'Indian Rupee (₹)', symbol: '₹', position: 'prefix' },
  { code: 'BRL', label: 'Brazilian Real (R$)', symbol: 'R$', position: 'prefix' },
  { code: 'MXN', label: 'Mexican Peso (MX$)', symbol: 'MX$', position: 'prefix' },
  { code: 'SGD', label: 'Singapore Dollar (S$)', symbol: 'S$', position: 'prefix' },
  { code: 'ZAR', label: 'South African Rand (ZAR)', symbol: 'ZAR', position: 'suffix' },
];

function addThousandsCommas(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Deterministic, ICU-independent currency formatter so SSR and all browsers match identically.
 */
export function formatPrice(amount: number | string, currencyCode = 'USD'): string {
  const num = Number(amount);
  const safeNum = Number.isFinite(num) ? Math.max(0, num) : 0;
  const code = /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : 'USD';

  const option = SUPPORTED_CURRENCIES.find((c) => c.code === code);
  const symbol = option?.symbol || code;
  const position = option?.position || 'suffix';

  const isZeroDecimal = code === 'JPY' || (code === 'HUF' && Number.isInteger(safeNum));
  const fixed = isZeroDecimal ? Math.round(safeNum).toString() : safeNum.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedNumber = decPart !== undefined
    ? `${addThousandsCommas(intPart)}.${decPart}`
    : addThousandsCommas(intPart);

  return position === 'prefix' ? `${symbol}${formattedNumber}` : `${formattedNumber} ${symbol}`;
}

export function getCurrencySymbol(currencyCode = 'USD'): string {
  return SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode)?.symbol || currencyCode;
}
