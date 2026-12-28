import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/cadastro", "/entrar", "/privacidade", "/termos"],
        disallow: [
          "/anamnese",
          "/contrato",
          "/escala",
          "/painel",
          "/agenda",
          "/pacientes",
          "/financeiro",
          "/configuracoes",
          "/onboarding",
          "/esqueci-senha",
          "/redefinir-senha",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
