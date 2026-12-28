import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Cadastro & Anamnese Inicial",
  robots: { index: false, follow: false },
};

export default function PublicAnamnesisLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
