import type { Metadata } from "next";
import { Bebas_Neue, Montserrat, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import AppProviders from "@/components/providers/app-providers";
import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/product";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const bebas = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas",
  display: "swap",
});

const montserrat = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} — Moldes de camisa de futebol com IA`,
  description: PRODUCT_TAGLINE,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${sans.variable} ${bebas.variable} ${montserrat.variable} h-full antialiased`}
    >
      <body className="min-h-full text-zinc-100">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
