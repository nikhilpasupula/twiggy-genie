import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Twiggy Genie — AI Food Concierge",
  description:
    "Swiggy/Zomato-inspired AI food ordering platform powered by Gemini + Groq fallback, remote MCP tools, deterministic M5 safety guardrails, and live SSE order tracking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased bg-[#FFF7ED] text-[#1C1917] selection:bg-saffron-100 selection:text-saffron-900">
        {children}
      </body>
    </html>
  );
}
