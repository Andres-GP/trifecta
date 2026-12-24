import { GeistMono } from "geist/font/mono";
import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { GithubIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { REPO } from "@/lib/site";
import "./globals.css";

const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const title = "Trifecta · Las empresas de Colombia, Chile y Perú en una sola tabla";
const description =
  "Ingresos, márgenes y deuda de las empresas más grandes de Colombia, Chile y Perú, pasados a dólares con la misma regla. Datos públicos de Supersociedades, CMF y SMV. Gratis.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, type: "website", locale: "es_CO" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#f5f2ea" };

const NAV = [
  ["/#tabla", "La tabla"],
  ["/#paises", "Países"],
  ["/#metodo", "Cómo se calcula"],
] as const;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${archivo.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
          <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
            <Link href="/" className="flex items-center gap-2.5 text-[17px] font-semibold">
              <Logo />
              Trifecta
            </Link>
            <div className="hidden items-center gap-1 text-sm text-ink-2 md:flex">
              {NAV.map(([href, label]) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink"
                >
                  {label}
                </Link>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <a
                href={REPO}
                className="hidden h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-ink-2 hover:bg-ink/5 hover:text-ink sm:flex"
              >
                <GithubIcon className="h-4 w-4" /> Código
              </a>
              <Link
                href="/#analista"
                className="inline-flex h-9 items-center rounded-lg bg-ink px-3.5 text-sm font-medium text-paper hover:bg-ink/85"
              >
                <span className="sm:hidden">Preguntar</span>
                <span className="hidden sm:inline">Pregúntale a los datos</span>
              </Link>
            </div>
          </nav>
        </header>
        {children}
        <footer className="mx-auto mt-28 max-w-6xl px-5 pb-12">
          <div className="flex flex-col gap-6 border-t border-ink pt-8 text-sm text-ink-2 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-2.5 text-ink">
              <Logo />
              <span className="font-semibold">Trifecta</span>
            </div>
            <ul className="grid gap-2 sm:text-right">
              <li>
                <a className="hover:text-ink" href="https://www.datos.gov.co/" rel="noreferrer">
                  Colombia: Supersociedades en datos.gov.co
                </a>
              </li>
              <li>
                <a className="hover:text-ink" href="https://www.cmfchile.cl/" rel="noreferrer">
                  Chile: estados financieros XBRL de la CMF
                </a>
              </li>
              <li>
                <a className="hover:text-ink" href="https://www.smv.gob.pe/" rel="noreferrer">
                  Perú: información financiera de la SMV
                </a>
              </li>
            </ul>
          </div>
          <p className="mt-6 max-w-2xl text-xs text-ink-3">
            Cifras de estados financieros públicos, convertidas a dólares por Trifecta. No es
            asesoría de inversión. No estamos afiliados a ningún regulador. Código abierto, MIT.
          </p>
        </footer>
      </body>
    </html>
  );
}
