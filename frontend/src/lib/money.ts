/**
 * Exact base-10 arithmetic for LKR money & quantities using BigInt (2 decimal places).
 * Never uses IEEE-754 floating-point math for financial totals or line amounts.
 */

const DECIMAL_RE = /^(-?)(\d+)(?:\.(\d+))?$/;

/** Parse a numeric string (up to 2dp, truncating/rounding half-up beyond 2dp) into integer cents. */
export function toCents(raw: string | null | undefined): bigint | null {
  if (raw === null || raw === undefined) return null;
  const s = raw.trim();
  if (s === "") return null;
  const m = DECIMAL_RE.exec(s);
  if (!m) return null;

  const neg = m[1] === "-";
  const intPart = m[2]!;
  const fracRaw = m[3] ?? "";
  let cents = BigInt(intPart + fracRaw.slice(0, 2).padEnd(2, "0"));
  if (fracRaw.length > 2 && Number(fracRaw[2]) >= 5) {
    cents += BigInt(1);
  }
  return neg ? -cents : cents;
}

/** Format integer cents back to an exact "0.00" decimal string. */
export function fromCents(cents: bigint): string {
  const neg = cents < BigInt(0);
  const abs = (neg ? -cents : cents).toString().padStart(3, "0");
  return `${neg ? "-" : ""}${abs.slice(0, -2)}.${abs.slice(-2)}`;
}

/** Exact (qty * rate) rounded half-up to 2 decimal places. Returns "0.00" if either side is invalid. */
export function multiplyAmount(qtyStr: string, rateStr: string): string {
  const q = toCents(qtyStr);
  const r = toCents(rateStr);
  if (q === null || r === null || q < BigInt(0) || r < BigInt(0)) return "0.00";
  // q (scaled 1e2) * r (scaled 1e2) = product (scaled 1e4). Round half-up to 1e2.
  const scaled = q * r;
  const rounded = (scaled + BigInt(50)) / BigInt(100);
  return fromCents(rounded);
}

/** Sum an array of exact decimal strings. */
export function sumAmounts(values: string[]): string {
  let total = BigInt(0);
  for (const v of values) {
    const c = toCents(v);
    if (c !== null) total += c;
  }
  return fromCents(total);
}

/**
 * Split a total into standard Prime Aluminium milestones: 50% Advance, 30% Progress, 20% Final.
 * Final takes the exact remainder so advance + progress + final === total to the cent.
 */
export function calculateMilestones(totalStr: string): {
  advance50: string;
  progress30: string;
  final20: string;
} {
  const total = toCents(totalStr) ?? BigInt(0);
  const adv = (total * BigInt(50) + BigInt(50)) / BigInt(100);
  const prog = (total * BigInt(30) + BigInt(50)) / BigInt(100);
  const fin = total - adv - prog;
  return {
    advance50: fromCents(adv),
    progress30: fromCents(prog),
    final20: fromCents(fin),
  };
}

/** Suggested milestone payment amount (capped to invoice outstanding if provided). */
export function suggestedMilestoneAmount(
  baseTotal: string,
  milestone: "advance_50" | "progress_30" | "final_20" | "custom",
  maxCap?: string | null,
): string {
  if (milestone === "custom") return "";
  const m = calculateMilestones(baseTotal);
  const raw =
    milestone === "advance_50"
      ? m.advance50
      : milestone === "progress_30"
        ? m.progress30
        : m.final20;

  if (maxCap) {
    const rawCents = toCents(raw) ?? BigInt(0);
    const capCents = toCents(maxCap) ?? BigInt(0);
    if (capCents >= BigInt(0) && rawCents > capCents) {
      return fromCents(capCents);
    }
  }
  return raw;
}

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function chunkToWords(n: number): string {
  const parts: string[] = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)]! + (n % 10 ? ` ${ONES[n % 10]}` : ""));
  } else if (n > 0) {
    parts.push(ONES[n]!);
  }
  return parts.join(" ");
}

/** Convert an exact LKR decimal string into Sri Lankan commercial receipt words. */
export function amountToWordsLKR(value: string): string {
  const centsTotal = toCents(value);
  if (centsTotal === null || centsTotal <= BigInt(0)) return "Zero Rupees Only";

  const rupees = centsTotal / BigInt(100);
  const cents = Number(centsTotal % BigInt(100));

  const scales = ["", "Thousand", "Million", "Billion", "Trillion"];
  const groups: string[] = [];
  let rem = rupees;
  let scaleIdx = 0;

  while (rem > BigInt(0) && scaleIdx < scales.length) {
    const chunk = Number(rem % BigInt(1000));
    if (chunk > 0) {
      const label = scales[scaleIdx];
      groups.unshift(label ? `${chunkToWords(chunk)} ${label}` : chunkToWords(chunk));
    }
    rem /= BigInt(1000);
    scaleIdx++;
  }

  const rupeeWords = groups.length > 0 ? groups.join(" ") : "Zero";
  if (cents > 0) {
    return `Sri Lankan Rupees ${rupeeWords} and ${chunkToWords(cents)} Cents Only`;
  }
  return `Sri Lankan Rupees ${rupeeWords} Only`;
}
