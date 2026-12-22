import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PatientForm } from "@/components/patient-form";
import { requireSessionContext } from "@/lib/session";
import { createPatientAction } from "@/modules/patients/actions";

export default async function NewPatientPage() {
  await requireSessionContext({ redirectOnUnauth: true });

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/pacientes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para pacientes
        </Link>
        <h1 className="font-serif text-3xl font-semibold text-foreground">
          Novo paciente
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Você pode salvar apenas o nome e WhatsApp agora e enviar o link público para o próprio
          paciente completar os dados e a anamnese inicial.
        </p>
      </div>

      <PatientForm
        action={createPatientAction}
        submitLabel="Cadastrar paciente"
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
