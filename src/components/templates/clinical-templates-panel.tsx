"use client";

import { useState } from "react";
import { ClipboardList, FileText, ShieldCheck } from "lucide-react";
import { AnamnesisTemplatesEditor } from "@/components/templates/anamnesis-templates-editor";
import { EvolutionTemplatesEditor } from "@/components/templates/evolution-templates-editor";
import { Badge } from "@/components/ui/primitives";
import type {
  AnamnesisTemplateDoc,
  EvolutionTemplateDoc,
} from "@/lib/firebase/types";

export function ClinicalTemplatesPanel({
  userId,
  organizationId,
  anamnesisTemplates,
  evolutionTemplates,
  onTemplatesChanged,
}: {
  userId: string;
  organizationId: string;
  anamnesisTemplates: AnamnesisTemplateDoc[];
  evolutionTemplates: EvolutionTemplateDoc[];
  onTemplatesChanged: () => Promise<void>;
}) {
  const [subTab, setSubTab] = useState<"anamnesis" | "evolutions">("anamnesis");

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher & CFP Integrity Note */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-3 shadow-2xs">
        <div className="inline-flex rounded-xl border border-border bg-surface-muted/60 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab("anamnesis")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
              subTab === "anamnesis"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" />
            <span>Anamnese Inicial</span>
            <span className="font-mono text-[11px] opacity-85">
              {anamnesisTemplates.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("evolutions")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
              subTab === "evolutions"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span>Modelos de Evolução</span>
            <span className="font-mono text-[11px] opacity-85">
              {evolutionTemplates.length}
            </span>
          </button>
        </div>

        <Badge tone="sage" className="self-start sm:self-auto">
          <ShieldCheck className="h-3 w-3" />
          Respostas antigas ficam protegidas (snapshot CFP)
        </Badge>
      </div>

      {subTab === "anamnesis" ? (
        <AnamnesisTemplatesEditor
          userId={userId}
          organizationId={organizationId}
          initialTemplates={anamnesisTemplates}
          onSaved={onTemplatesChanged}
        />
      ) : (
        <EvolutionTemplatesEditor
          userId={userId}
          organizationId={organizationId}
          initialTemplates={evolutionTemplates}
          onSaved={onTemplatesChanged}
        />
      )}
    </div>
  );
}
