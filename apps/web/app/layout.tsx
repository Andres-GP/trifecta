import { GeistMono } from "geist/font/mono";
import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { GithubIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { DATA } from "@/lib/data";
import { AUTHOR, REPO } from "@/lib/site";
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
  authors: [AUTHOR],
  creator: AUTHOR.name,
  openGraph: { title, description, type: "website", locale: "es_CO" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#070b14", colorScheme: "dark" };

// Rendered as native anchors: next/link ignores a second click on the current hash.
const NAV = [
  ["/#tabla", "Screener"],
  ["/crecimiento", "Crecimiento"],
  ["/#paises", "Países"],
  ["/#analista", "Analista"],
  ["/#metodo", "Método"],
] as const;

const rate = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${archivo.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-xl">
          <nav className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-5">
            <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
              <Logo />
              Trifecta
            </Link>
            <Link href="/crecimiento" className="ml-auto text-sm text-fg-2 hover:text-fg md:hidden">
              Crecimiento
            </Link>
            <div className="hidden items-center text-sm text-fg-2 md:flex">
              {NAV.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-md px-3 py-1.5 transition hover:bg-panel-2 hover:text-fg"
                >
                  {label}
                </a>
              ))}
            </div>
            <a
              href={REPO}
              aria-label="Código en GitHub"
              className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-fg-2 ring-1 ring-line hover:text-fg hover:ring-line-2"
            >
              <GithubIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Código</span>
            </a>
          </nav>
          <div className="border-t border-line bg-bg-2/60">
            <div className="mx-auto flex h-8 max-w-7xl items-center gap-6 overflow-x-auto px-5 text-[11px] whitespace-nowrap">
              <span className="label">FY{DATA.year} · USD por moneda</span>
              {DATA.fx.map((r) => (
                <span key={r.currency} className="num flex gap-2 text-fg-2" title={r.source}>
                  <span className="text-fg-3">USD/{r.currency}</span>
                  {rate(r.average)}
                  <span className="text-fg-3">prom.</span>
                  {rate(r.yearEnd)}
                  <span className="text-fg-3">cierre</span>
                </span>
              ))}
            </div>
          </div>
        </header>
        {children}
        <footer className="mx-auto mt-24 max-w-7xl px-5 pb-12">
          <div className="grid gap-8 border-t border-line pt-8 text-sm text-fg-2 sm:grid-cols-[1fr_auto]">
            <div>
              <div className="flex items-center gap-2.5 text-fg">
                <Logo />
                <span className="font-semibold">Trifecta</span>
              </div>
              <p className="mt-4 max-w-md text-xs leading-relaxed text-fg-3">
                Cifras de estados financieros públicos, convertidas a dólares por Trifecta. No es
                asesoría de inversión. No estamos afiliados a ningún regulador. Código abierto, MIT.
              </p>
              <p className="mt-4 text-sm">
                Hecho por{" "}
                <a
                  className="text-fg underline decoration-line-2 underline-offset-4 hover:decoration-fg"
                  href={AUTHOR.url}
                  rel="author"
                >
                  {AUTHOR.name}
                </a>
              </p>
            </div>
            <ul className="grid gap-2 sm:text-right">
              <li className="label">Fuentes</li>
              <li>
                <a className="hover:text-fg" href="https://www.datos.gov.co/" rel="noreferrer">
                  Colombia · Supersociedades
                </a>
              </li>
              <li>
                <a className="hover:text-fg" href="https://www.cmfchile.cl/" rel="noreferrer">
                  Chile · CMF, XBRL
                </a>
              </li>
              <li>
                <a className="hover:text-fg" href="https://www.smv.gob.pe/" rel="noreferrer">
                  Perú · SMV
                </a>
              </li>
            </ul>
          </div>
        </footer>
      </body>
    </html>
  );
}
