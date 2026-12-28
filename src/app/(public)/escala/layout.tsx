import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Escala de Acompanhamento Clínico",
  robots: { index: false, follow: false },
};

export default function PublicAssessmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
