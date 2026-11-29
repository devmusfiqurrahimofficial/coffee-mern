// Products are stored in USD and shown to customers in BDT.
const USD_TO_BDT = 123.15;

export const formatBdt = (value: number | string | null | undefined): string =>
  `৳${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

export const usdToBdt = (usd: unknown): number => Math.round((Number(usd) || 0) * USD_TO_BDT);

export const bdtToUsd = (bdt: unknown): number => Math.round(((Number(bdt) || 0) / USD_TO_BDT) * 100) / 100;
