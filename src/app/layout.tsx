import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
});

export const metadata: Metadata = {
  title: "RUDRA SocialFlow AI — Content & Publishing Automation",
  description:
    "AI-powered social media content generation, claim validation, approval workflow, and BullMQ publishing automation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen antialiased font-[family-name:var(--font-jakarta)] bg-slate-50 text-slate-900"
      >
        {children}
      </body>
    </html>
  );
}
