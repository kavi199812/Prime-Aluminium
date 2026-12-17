import type { Metadata } from "next";
import { JetBrains_Mono, Poppins } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Prime Aluminium", template: "%s | Prime Aluminium" },
  description: "Project-based fabrication & financial management for Prime Aluminium (Pvt) Ltd.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${poppins.variable} ${jetbrainsMono.variable}`}>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F8F9FB] font-sans text-slate-900 antialiased selection:bg-violet-100 selection:text-violet-900"
      >
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
