"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck, Trash2, User } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, getErrorMessage } from "@/lib/api";
import { ROLE_LABEL, type AuthUser } from "@/lib/auth";

export default function ProfilePage() {
  const { user, updateUser } = useAuth();

  // 1. Profile Info form
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // 2. Quick 4-Digit PIN form
  const [pinDigits, setPinDigits] = useState<string[]>(["", "", "", ""]);
  const [showPin, setShowPin] = useState(false);
  const [pinCurrentPassword, setPinCurrentPassword] = useState("");
  const [savingPin, setSavingPin] = useState(false);
  const [removingPin, setRemovingPin] = useState(false);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);
  const pinRefs = useRef<(HTMLInputElement | null)[]>([]);

  // 3. Change Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);
  const [passMsg, setPassMsg] = useState<string | null>(null);
  const [passErr, setPassErr] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setSavingProfile(true);
    try {
      const res = await api.patch<{ data: AuthUser }>("/profile", {
        name: name.trim(),
        email: email.trim(),
      });
      updateUser(res.data.data);
      setProfileMsg("Profile details updated.");
    } catch (err) {
      setProfileErr(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  }

  function handlePinDigit(index: number, raw: string) {
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      setPinDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }
    const next = [...pinDigits];
    let pos = index;
    for (const ch of clean) {
      if (pos > 3) break;
      next[pos] = ch;
      pos++;
    }
    setPinDigits(next);
    if (pos <= 3) pinRefs.current[pos]?.focus();
  }

  function handlePinKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !pinDigits[index] && index > 0) {
      e.preventDefault();
      setPinDigits((prev) => {
        const next = [...prev];
        next[index - 1] = "";
        return next;
      });
      pinRefs.current[index - 1]?.focus();
    }
  }

  async function handleSavePin(e: React.FormEvent) {
    e.preventDefault();
    setPinErr(null);
    setPinMsg(null);
    const code = pinDigits.join("");
    if (!/^\d{4}$/.test(code)) {
      setPinErr("Enter all 4 numeric digits for your Quick PIN.");
      return;
    }
    if (!pinCurrentPassword) {
      setPinErr("Enter your current password to confirm the PIN change.");
      return;
    }

    setSavingPin(true);
    try {
      const res = await api.put<{ message: string; data: AuthUser }>("/profile/pin", {
        current_password: pinCurrentPassword,
        pin: code,
      });
      updateUser(res.data.data);
      setPinDigits(["", "", "", ""]);
      setPinCurrentPassword("");
      setPinMsg(res.data.message);
    } catch (err) {
      setPinErr(getErrorMessage(err));
    } finally {
      setSavingPin(false);
    }
  }

  async function handleRemovePin() {
    setPinErr(null);
    setPinMsg(null);
    if (!pinCurrentPassword) {
      setPinErr("Enter your current password above to disable Quick PIN.");
      return;
    }
    setRemovingPin(true);
    try {
      const res = await api.delete<{ message: string; data: AuthUser }>("/profile/pin", {
        data: { current_password: pinCurrentPassword },
      });
      updateUser(res.data.data);
      setPinDigits(["", "", "", ""]);
      setPinCurrentPassword("");
      setPinMsg(res.data.message);
    } catch (err) {
      setPinErr(getErrorMessage(err));
    } finally {
      setRemovingPin(false);
    }
  }

  async function handleSavePassword(e: React.FormEvent) {
    e.preventDefault();
    setPassErr(null);
    setPassMsg(null);

    if (newPassword.length < 8) {
      setPassErr("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassErr("New password and confirmation do not match.");
      return;
    }

    setSavingPass(true);
    try {
      const res = await api.put<{ message: string }>("/profile/password", {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPassMsg(res.data.message);
    } catch (err) {
      setPassErr(getErrorMessage(err));
    } finally {
      setSavingPass(false);
    }
  }

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight text-slate-900">Profile &amp; security</h1>
        <p className="text-[13px] text-slate-500">
          Manage your account details, 4-digit Quick PIN sign-in, and login password.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Card 1: Profile Details */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7C5CFA]">
                <User className="h-4 w-4" aria-hidden />
              </div>
              <div>
                <CardTitle>Profile details</CardTitle>
                <CardDescription className="text-xs">Update your display name and login email.</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveProfile} className="space-y-4">
              {profileMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                  {profileMsg}
                </div>
              )}
              {profileErr && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {profileErr}
                </div>
              )}

              <div className="flex items-center justify-between rounded-xl bg-[#F8F9FB] px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-500">Assigned Role</span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-violet-50 px-2.5 py-0.5 font-semibold text-[#6D4AE8]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  {ROLE_LABEL[user.role]}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-name">Full Name</Label>
                <Input
                  id="prof-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-email">Email Address</Label>
                <Input
                  id="prof-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 rounded-xl"
                  required
                />
              </div>

              <Button
                type="submit"
                disabled={savingProfile}
                className="h-9 rounded-xl bg-[#7C5CFA] px-4 text-xs font-medium text-white hover:bg-[#6D4AE8]"
              >
                {savingProfile && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />}
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Card 2: Quick 4-Digit PIN */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-50 text-[#7C5CFA]">
                  <KeyRound className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <CardTitle>4-digit quick PIN</CardTitle>
                  <CardDescription className="text-xs">
                    Sign in instantly on the PIN tab without clicking a button.
                  </CardDescription>
                </div>
              </div>
              <span
                className={`rounded-lg px-2.5 py-0.5 text-[11px] font-semibold ${
                  user.has_pin ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                }`}
              >
                {user.has_pin ? "PIN Active" : "Not Set"}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSavePin} className="space-y-4">
              {pinMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                  {pinMsg}
                </div>
              )}
              {pinErr && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {pinErr}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{user.has_pin ? "New 4-Digit PIN" : "Set 4-Digit PIN"}</Label>
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    {showPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showPin ? "Hide" : "Show"}
                  </button>
                </div>

                <div className="flex gap-2.5">
                  {pinDigits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        pinRefs.current[i] = el;
                      }}
                      type={showPin ? "text" : "password"}
                      inputMode="numeric"
                      aria-label={`New PIN digit ${i + 1}`}
                      maxLength={4}
                      value={d}
                      onChange={(e) => handlePinDigit(i, e.target.value)}
                      onKeyDown={(e) => handlePinKeyDown(i, e)}
                      className="h-12 w-12 rounded-xl border-2 border-[#E2E6EF] bg-[#F8F9FB] text-center font-mono text-xl font-bold text-slate-900 outline-none focus:border-[#7C5CFA] focus:bg-white focus:ring-3 focus:ring-violet-100"
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pin-curr-pass">Current Password (required to confirm)</Label>
                <Input
                  id="pin-curr-pass"
                  type="password"
                  autoComplete="current-password"
                  value={pinCurrentPassword}
                  onChange={(e) => setPinCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="h-10 rounded-xl"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  disabled={savingPin}
                  className="h-9 rounded-xl bg-[#7C5CFA] px-4 text-xs font-medium text-white hover:bg-[#6D4AE8]"
                >
                  {savingPin && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />}
                  {user.has_pin ? "Update PIN" : "Enable Quick PIN"}
                </Button>

                {user.has_pin && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={removingPin}
                    onClick={() => void handleRemovePin()}
                    className="h-9 rounded-xl border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                  >
                    {removingPin ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Trash2 className="mr-1.5 h-3.5 w-3.5" />}
                    Disable PIN
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Card 3: Change Password */}
        <Card className="lg:col-span-12">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <Lock className="h-4 w-4" aria-hidden />
              </div>
              <div>
                <CardTitle>Change password</CardTitle>
                <CardDescription className="text-xs">
                  Use a strong password of at least 8 characters.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSavePassword} className="space-y-4">
              {passMsg && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                  {passMsg}
                </div>
              )}
              {passErr && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {passErr}
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="curr-pass">Current Password</Label>
                  <Input
                    id="curr-pass"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="h-10 rounded-xl"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-pass">New Password</Label>
                  <Input
                    id="new-pass"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="h-10 rounded-xl"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="confirm-pass">Confirm New Password</Label>
                  <Input
                    id="confirm-pass"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="h-10 rounded-xl"
                    required
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={savingPass}
                className="h-9 rounded-xl bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800"
              >
                {savingPass && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" aria-hidden />}
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
