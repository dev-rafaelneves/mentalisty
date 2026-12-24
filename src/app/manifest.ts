import type { MetadataRoute } from "next";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mentalisty — Gestão Clínica para Psicólogos",
    short_name: "Mentalisty",
    description:
      "Agenda, prontuário psicológico (CFP/LGPD) e controle financeiro pensado para psicólogos autônomos.",
    start_url: "/painel",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f7f4ee",
    theme_color: "#1f4e42",
    lang: "pt-BR",
    categories: ["medical", "productivity", "business"],
    shortcuts: [
      {
        name: "Agenda do Dia",
        short_name: "Agenda",
        url: "/agenda?view=day",
      },
      {
        name: "Pacientes",
        short_name: "Pacientes",
        url: "/pacientes",
      },
      {
        name: "Financeiro",
        short_name: "Financeiro",
        url: "/financeiro",
      },
    ],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
