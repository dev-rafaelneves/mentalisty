import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mentalisty — Gestão Clínica para Psicólogos",
    short_name: "Mentalisty",
    description:
      "Agenda, prontuário psicológico (CFP/LGPD) e controle financeiro pensado para psicólogos autônomos.",
    start_url: "/painel",
    display: "standalone",
    background_color: "#f8f7f4",
    theme_color: "#2d5a4c",
    lang: "pt-BR",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
