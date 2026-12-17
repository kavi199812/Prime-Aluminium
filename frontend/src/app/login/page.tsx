"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Delete, Grid3X3, KeyRound, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandLogo } from "@/components/brand-logo";
import { useAuth } from "@/components/auth-provider";
import { getErrorMessage } from "@/lib/api";

const schema = z.object({
  email: z.string().min(1, "Email is required").email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});
type FormValues = z.infer<typeof schema>;

type LoginTab = "pin" | "password";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login, loginWithPin } = useAuth();

  const [tab, setTab] = useState<LoginTab>("pin");
  const [serverError, setServerError] = useState<string | null>(null);

  // 4-digit Quick PIN state (auto-submits on 4th digit without pressing a button)
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [pinSubmitting, setPinSubmitting] = useState(false);
  const [showKeypad, setShowKeypad] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [loading, user, router]);

  useEffect(() => {
    if (tab === "pin") {
      setTimeout(() => inputRefs.current[0]?.focus(), 30);
    }
  }, [tab]);

  const submitPin = useCallback(
    async (code: string) => {
      if (pinSubmitting) return;
      setServerError(null);
      setPinSubmitting(true);
      try {
        await loginWithPin(code);
        router.replace("/dashboard");
      } catch (e) {
        setServerError(getErrorMessage(e));
        setDigits(["", "", "", ""]);
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      } finally {
        setPinSubmitting(false);
      }
    },
    [loginWithPin, pinSubmitting, router],
  );

  function handleDigitChange(index: number, raw: string) {
    if (pinSubmitting) return;
    const onlyDigits = raw.replace(/\D/g, "");
    if (!onlyDigits) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    // Handle typing or pasting multiple digits
    const next = [...digits];
    let pos = index;
    for (const ch of onlyDigits) {
      if (pos > 3) break;
      next[pos] = ch;
      pos++;
    }
    setDigits(next);

    if (next.every((d) => d.length === 1)) {
      void submitPin(next.join(""));
    } else if (pos <= 3) {
      inputRefs.current[pos]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (pinSubmitting) return;
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      e.preventDefault();
      setDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      inputRefs.current[index - 1]?.focus();
    }
  }

  function pressKeypad(num: string) {
    if (pinSubmitting) return;
    const idx = digits.findIndex((d) => d === "");
    if (idx === -1) return;
    handleDigitChange(idx, num);
  }

  function backspaceKeypad() {
    if (pinSubmitting) return;
    const lastFilled = [...digits].reverse().findIndex((d) => d !== "");
    if (lastFilled === -1) return;
    const idx = 3 - lastFilled;
    setDigits((prev) => {
      const next = [...prev];
      next[idx] = "";
      return next;
    });
    inputRefs.current[idx]?.focus();
  }

  function clearPin() {
    if (pinSubmitting) return;
    setDigits(["", "", "", ""]);
    setServerError(null);
    inputRefs.current[0]?.focus();
  }

  async function onSubmitPassword(values: FormValues) {
    setServerError(null);
    try {
      await login(values.email, values.password);
      router.replace("/dashboard");
    } catch (e) {
      setServerError(getErrorMessage(e));
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#F6F5FC] via-[#F8F9FB] to-[#EFEBFB] px-4 py-8">
      <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-violet-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-sky-200/35 blur-3xl" />

      <div className="relative z-10 w-full max-w-[420px]">
        <div className="mb-7 text-center">
          <BrandLogo size="lg" className="mx-auto mb-4 shadow-md" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Prime Aluminium (Pvt) Ltd.</h1>
          <p className="mt-1 text-[13px] font-medium text-slate-500">
            Fabrication &amp; Financial Management Suite
          </p>
        </div>

        <Card className="rounded-2xl border-[#E8EBF3] bg-white/95 shadow-[0_8px_30px_rgba(16,24,40,0.06)] backdrop-blur">
          <CardHeader className="space-y-4 pb-2">
            <div>
              <CardTitle className="text-lg font-semibold text-slate-900">Welcome back</CardTitle>
              <CardDescription className="text-[13px]">
                {tab === "pin"
                  ? "Enter your 4-digit Quick PIN — signs in automatically."
                  : "Sign in with your company email and password."}
              </CardDescription>
            </div>

            {/* 2-Tab Login Mode Switcher */}
            <div role="tablist" aria-label="Sign-in method" className="grid grid-cols-2 rounded-xl bg-[#F4F5F8] p-1">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "pin"}
                onClick={() => {
                  setTab("pin");
                  setServerError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === "pin" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 text-[#7C5CFA]" aria-hidden />
                4-Digit PIN
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "password"}
                onClick={() => {
                  setTab("password");
                  setServerError(null);
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                  tab === "password" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Mail className="h-3.5 w-3.5 text-[#7C5CFA]" aria-hidden />
                Email &amp; Password
              </button>
            </div>
          </CardHeader>

          <CardContent>
            {serverError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13px] text-rose-700"
              >
                {serverError}
              </div>
            )}

            {tab === "pin" ? (
              <div className="space-y-5">
                {/* 4 Auto-Submitting PIN Digit Boxes */}
                <div className="flex justify-center gap-3 pt-1">
                  {digits.map((digit, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        inputRefs.current[i] = el;
                      }}
                      type="password"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      aria-label={`PIN digit ${i + 1}`}
                      maxLength={4}
                      value={digit}
                      disabled={pinSubmitting}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(i, e)}
                      className={`h-14 w-14 rounded-2xl border-2 text-center font-mono text-2xl font-bold outline-none transition-all ${
                        digit
                          ? "border-[#7C5CFA] bg-violet-50/40 text-slate-900"
                          : "border-[#E2E6EF] bg-[#F8F9FB] text-slate-900 focus:border-[#7C5CFA] focus:bg-white focus:ring-4 focus:ring-violet-100"
                      }`}
                    />
                  ))}
                </div>

                {pinSubmitting ? (
                  <div className="flex items-center justify-center gap-2 py-2 text-xs font-medium text-[#7C5CFA]">
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    Verifying PIN &amp; signing you in…
                  </div>
                ) : (
                  <div className="space-y-2 text-center">
                    <p className="text-[11.5px] text-slate-400">
                      Enter your 4-digit PIN — signs in automatically on the 4th digit.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowKeypad((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7C5CFA] transition-colors hover:text-[#6D4AE8] hover:underline"
                    >
                      <Grid3X3 className="h-3.5 w-3.5" aria-hidden />
                      {showKeypad ? "Hide keypad" : "Open keypad"}
                    </button>
                  </div>
                )}

                {/* Optional Touch / Mouse Numeric Keypad (hidden by default) */}
                {showKeypad && (
                  <div className="mx-auto grid max-w-[252px] grid-cols-3 gap-2 pt-1">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={pinSubmitting}
                        onClick={() => pressKeypad(n)}
                        className="flex h-11 items-center justify-center rounded-xl border border-[#ECEFF5] bg-[#F8F9FB] text-base font-semibold text-slate-800 transition-all hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D4AE8] active:scale-95 disabled:opacity-50"
                      >
                        {n}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={pinSubmitting}
                      onClick={clearPin}
                      className="flex h-11 items-center justify-center rounded-xl border border-[#ECEFF5] bg-white text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-800 disabled:opacity-50"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      disabled={pinSubmitting}
                      onClick={() => pressKeypad("0")}
                      className="flex h-11 items-center justify-center rounded-xl border border-[#ECEFF5] bg-[#F8F9FB] text-base font-semibold text-slate-800 transition-all hover:border-violet-200 hover:bg-violet-50 hover:text-[#6D4AE8] active:scale-95 disabled:opacity-50"
                    >
                      0
                    </button>
                    <button
                      type="button"
                      aria-label="Backspace"
                      disabled={pinSubmitting}
                      onClick={backspaceKeypad}
                      className="flex h-11 items-center justify-center rounded-xl border border-[#ECEFF5] bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                    >
                      <Delete className="h-4 w-4" aria-hidden />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit(onSubmitPassword)} noValidate className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-[13px] font-medium text-slate-700">
                    Email address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="owner@primealuminium.lk"
                    autoComplete="username"
                    aria-invalid={!!errors.email}
                    className="h-10 rounded-xl bg-[#F8F9FB] px-3.5 focus-visible:bg-white"
                    {...register("email")}
                  />
                  {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-[13px] font-medium text-slate-700">
                    Password
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    autoComplete="current-password"
                    aria-invalid={!!errors.password}
                    className="h-10 rounded-xl bg-[#F8F9FB] px-3.5 focus-visible:bg-white"
                    {...register("password")}
                  />
                  {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
                </div>

                <Button
                  type="submit"
                  className="mt-1 h-10 w-full rounded-xl bg-[#7C5CFA] text-[13.5px] font-medium text-white shadow-xs hover:bg-[#6D4AE8]"
                  disabled={isSubmitting}
                >
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                  {isSubmitting ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <p className="mt-6 text-center text-[11px] font-medium tracking-wider text-slate-400 uppercase">
          Fabrication Beyond Your Imagination
        </p>
      </div>
    </main>
  );
}
