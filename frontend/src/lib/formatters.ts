/**
 * Money arrives from the API as exact decimal STRINGS ("2000000.00").
 * We format by string manipulation so no float rounding ever touches a financial value.
 */
export function formatLKR(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "Rs. 0.00";

  let s = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) return "Rs. 0.00";

  const negative = s.startsWith("-");
  if (negative) s = s.slice(1);

  const [intPartRaw, fracRaw = ""] = s.split(".");
  let intPart = intPartRaw.replace(/^0+(?=\d)/, "");
  let frac = fracRaw.padEnd(2, "0");

  // Round half-up on the 3rd decimal, using digits only (rare: API always sends 2 dp).
  if (frac.length > 2) {
    const roundUp = Number(frac[2]) >= 5;
    frac = frac.slice(0, 2);
    if (roundUp) {
      const bumped = (BigInt(intPart + frac) + BigInt(1)).toString().padStart(3, "0");
      intPart = bumped.slice(0, -2);
      frac = bumped.slice(-2);
    }
  }

  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const isZero = /^0+$/.test(intPart) && frac === "00";

  return `${negative && !isZero ? "-" : ""}Rs. ${grouped}.${frac}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}
