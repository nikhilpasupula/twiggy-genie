import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — AI Food Concierge",
  description:
    "Safety-guarded AI food ordering powered by Gemini, remote MCP tools, deterministic diet & allergen guardrails, and live order tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#F7F7F5] text-stone-900 selection:bg-saffron-100 selection:text-saffron-900">
        {children}
      </body>
    </html>
  );
}
