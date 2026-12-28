import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import { AuthProvider } from "@/components/auth-provider";
import {
  THEME_INIT_SCRIPT,
  ThemeProvider,
} from "@/components/theme-provider";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Mentalisty — Prontuário CFP, Agenda e Financeiro para Psicólogos",
    template: "%s | Mentalisty",
  },
  description:
    "Sistema para psicólogos autônomos: agenda com bloqueios e .ics CFP, prontuário imutável (SHA-256), contrato terapêutico digital, escalas PHQ-9/GAD-7/DASS-21, documentos CFP, Livro-Caixa e Receita Saúde.",
  keywords: [
    "sistema para psicólogos",
    "prontuário eletrônico psicologia CFP",
    "agenda para psicólogo autônomo",
    "receita saúde psicólogos",
    "livro caixa carnê leão psicólogo",
    "contrato terapêutico digital LGPD",
    "PHQ-9 GAD-7 DASS-21 psicologia",
    "documentos CFP resolução 06/2019",
  ],
  applicationName: "Mentalisty",
  authors: [{ name: "Mentalisty" }],
  creator: "Mentalisty",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: siteUrl,
    siteName: "Mentalisty",
    title: "Mentalisty — Prontuário CFP, Agenda e Financeiro para Psicólogos",
    description:
      "Agenda clínica com .ics sigiloso, prontuário imutável (SHA-256), contrato digital LGPD, escalas PHQ-9/GAD-7/DASS-21, documentos CFP e Receita Saúde em um espaço sereno e gratuito para começar.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Mentalisty — Gestão Clínica para Psicólogos sob CFP e LGPD",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Mentalisty — Gestão Clínica para Psicólogos (CFP & LGPD)",
    description:
      "Prontuário CFP imutável, agenda recorrente com .ics, contrato terapêutico digital, escalas clínicas e Receita Saúde.",
    images: ["/og-image.png"],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mentalisty",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#1f4e42" },
    { media: "(prefers-color-scheme: dark)", color: "#0f1714" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
