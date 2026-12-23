"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Link2, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { PatientForm } from "@/components/patient-form";
import { Badge } from "@/components/ui/primitives";
import { createPatient } from "@/modules/patients/service";

export default function NewPatientPage() {
  const router = useRouter();
  const { workspace } = useAuth();

  if (!workspace) return null;

  return (
    <div className="space-y-6">
      <Link
        href="/pacientes"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Voltar para pacientes
      </Link>

      <section className="rounded-3xl border border-border bg-surface bg-editorial-atmosphere p-6 sm:p-7 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-terracotta">
            Novo Cadastro
          </p>
          <Badge tone="sage">
            <Sparkles className="h-3 w-3" />
            Cadastro rápido ou completo
          </Badge>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-[-0.02em] text-foreground">
          Cadastrar paciente
        </h1>

        <p className="text-sm text-muted-foreground leading-relaxed max-w-2xl">
          Você pode salvar apenas o <strong className="text-foreground">nome</strong> e o{" "}
          <strong className="text-foreground">WhatsApp</strong> agora e, na tela seguinte,
          enviar o{" "}
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            <Link2 className="h-3.5 w-3.5" />
            link público de Anamnese + LGPD
          </span>{" "}
          para o próprio paciente completar os dados no celular.
        </p>
      </section>

      <PatientForm
        submitLabel="Cadastrar paciente"
        showSuccessBanner={false}
        onSave={async (input) => {
          const { id } = await createPatient(
            {
              userId: workspace.user.id,
              organizationId: workspace.organization.id,
            },
            input,
          );
          router.push(`/pacientes/detalhe?id=${id}`);
        }}
        defaults={{
          fullName: "",
          socialName: "",
          birthDate: "",
          cpfMasked: null,
          email: "",
          phoneWhatsapp: "",
          emergencyContactName: "",
          emergencyContactPhone: "",
          emergencyContactRelation: "",
          payerIsPatient: true,
          payerName: "",
          payerCpfMasked: null,
          billingMode: "PER_SESSION",
          defaultSessionPriceBrl: "",
          defaultModality: "ONLINE",
          telehealthUrl: "",
        }}
      />
    </div>
  );
}
