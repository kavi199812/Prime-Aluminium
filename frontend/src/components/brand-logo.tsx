import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-9 w-9 rounded-xl p-1.5", img: "h-6 w-6" },
  md: { box: "h-12 w-12 rounded-xl p-2", img: "h-8 w-8" },
  lg: { box: "h-14 w-14 rounded-2xl p-2.5", img: "h-9 w-9" },
};

/**
 * Prime Aluminium (Pvt) Ltd. official geometric P emblem.
 * Uses a dark architectural container so the silver-white mark stays crisp on screen & A4 print.
 */
export function BrandLogo({ size = "sm", className }: BrandLogoProps) {
  const s = SIZE_MAP[size];
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#18181B] shadow-xs",
        s.box,
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Prime Aluminium (Pvt) Ltd. logo"
        className={cn("object-contain", s.img)}
      />
    </div>
  );
}
