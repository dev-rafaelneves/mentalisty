import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contrato Terapêutico Digital",
  robots: { index: false, follow: false },
};

export default function PublicContractLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
