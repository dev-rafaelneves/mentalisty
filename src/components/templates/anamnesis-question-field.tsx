"use client";

import { Check } from "lucide-react";
import { FieldLabel, Input, Textarea } from "@/components/ui/primitives";
import type { AnamnesisQuestionItem } from "@/lib/firebase/types";
import {
  formatYesNoAnswer,
  parseYesNoAnswer,
} from "@/modules/templates/presets";

/**
 * Renders any of the 4 supported Anamnesis question field types:
 * - long_text (Textarea)
 * - short_text (Input)
 * - yes_no (Sim / Não segmented toggle + optional details Input)
 * - single_choice (accessible pill/radio options)
 *
 * Always serializes cleanly to a single human-readable string compatible
 * with `Record<string, string>`, CFP Prontuário PDF exports, and JSON backups.
 */
export function AnamnesisQuestionField({
  question,
  idPrefix,
  value,
  onChange,
  disabled = false,
}: {
  question: AnamnesisQuestionItem;
  idPrefix: string;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
}) {
  const fieldId = `${idPrefix}_${question.id}`;
  const type = question.type ?? "long_text";

  if (type === "short_text") {
    return (
      <div>
        <FieldLabel htmlFor={fieldId}>
          {question.label}
          {question.required ? " *" : ""}
        </FieldLabel>
        <Input
          id={fieldId}
          required={question.required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={question.placeholder || "Digite sua resposta..."}
        />
      </div>
    );
  }

  if (type === "yes_no") {
    const parsed = parseYesNoAnswer(value);
    return (
      <div className="space-y-2">
        <FieldLabel htmlFor={`${fieldId}_details`}>
          {question.label}
          {question.required ? " *" : ""}
        </FieldLabel>
        <div className="grid grid-cols-2 gap-2 max-w-xs">
          {(["Sim", "Não"] as const).map((option) => {
            const selected = parsed.choice === option;
            return (
              <button
                key={option}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() =>
                  onChange(
                    formatYesNoAnswer(
                      option,
                      option === "Sim" ? parsed.details : "",
                    ),
                  )
                }
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {selected ? <Check className="h-3.5 w-3.5" /> : null}
                {option}
              </button>
            );
          })}
        </div>
        {parsed.choice === "Sim" ? (
          <Input
            id={`${fieldId}_details`}
            disabled={disabled}
            value={parsed.details}
            onChange={(e) => onChange(formatYesNoAnswer("Sim", e.target.value))}
            placeholder={
              question.placeholder || "Se desejar, acrescente detalhes..."
            }
          />
        ) : null}
      </div>
    );
  }

  if (type === "single_choice") {
    const options = (question.options ?? []).filter((o) => o.trim().length > 0);
    return (
      <div className="space-y-2">
        <FieldLabel>
          {question.label}
          {question.required ? " *" : ""}
        </FieldLabel>
        <div className="flex flex-wrap gap-2">
          {options.map((opt) => {
            const selected = value === opt;
            return (
              <button
                key={opt}
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => onChange(selected ? "" : opt)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium text-left transition-all cursor-pointer disabled:opacity-50 ${
                  selected
                    ? "border-primary bg-accent text-accent-foreground ring-1 ring-primary/25 shadow-2xs"
                    : "border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                {selected ? (
                  <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                ) : null}
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <FieldLabel htmlFor={fieldId}>
        {question.label}
        {question.required ? " *" : ""}
      </FieldLabel>
      <Textarea
        id={fieldId}
        required={question.required}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={question.placeholder || "Escreva sua resposta aqui..."}
      />
    </div>
  );
}
