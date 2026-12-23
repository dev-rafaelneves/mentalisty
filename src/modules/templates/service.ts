import { auditLog } from "@/lib/audit";
import { getStore, type MentalistyStore } from "@/lib/firebase/store";
import type {
  AnamnesisQuestionItem,
  AnamnesisTemplateDoc,
  EvolutionTemplateDoc,
  OrganizationMemberDoc,
  OrganizationSettingsDoc,
} from "@/lib/firebase/types";
import {
  buildDefaultAnamnesisTemplates,
  buildDefaultEvolutionTemplates,
  pickDefaultAnamnesisTemplate,
  resolveOrganizationAnamnesisTemplates,
  resolveOrganizationEvolutionTemplates,
} from "./presets";
import {
  saveAnamnesisTemplatesSchema,
  saveEvolutionTemplatesSchema,
  type AnamnesisTemplateInput,
  type EvolutionTemplateInput,
} from "./validators";

export interface TemplateActorContext {
  userId: string;
  organizationId: string;
}

async function assertOrgMember(
  ctx: TemplateActorContext,
  store: MentalistyStore,
): Promise<void> {
  const membership = await store.getDoc<OrganizationMemberDoc>(
    `organizations/${ctx.organizationId}/members/${ctx.userId}`,
  );
  if (!membership) {
    throw new Error("Acesso negado à organização solicitada.");
  }
}

export async function getOrganizationClinicalTemplates(
  organizationId: string,
  store: MentalistyStore = getStore(),
): Promise<{
  anamnesisTemplates: AnamnesisTemplateDoc[];
  evolutionTemplates: EvolutionTemplateDoc[];
}> {
  const settings = await store.getDoc<OrganizationSettingsDoc>(
    `organizations/${organizationId}/settings/default`,
  );

  return {
    anamnesisTemplates: resolveOrganizationAnamnesisTemplates(settings),
    evolutionTemplates: resolveOrganizationEvolutionTemplates(settings),
  };
}

function sanitizeQuestions(
  questions: AnamnesisTemplateInput["questions"],
): AnamnesisQuestionItem[] {
  const seen = new Set<string>();
  return questions.map((q, idx) => {
    let id = q.id.trim() || `q_${idx + 1}`;
    while (seen.has(id)) {
      id = `${id}_${idx + 1}`;
    }
    seen.add(id);

    const item: AnamnesisQuestionItem = {
      id,
      label: q.label.trim(),
      type: q.type ?? "long_text",
      required: Boolean(q.required),
    };

    const placeholder = q.placeholder?.trim();
    if (placeholder) {
      item.placeholder = placeholder;
    }
    if (item.type === "single_choice") {
      item.options = (q.options ?? []).map((o) => o.trim()).filter(Boolean);
    }

    return item;
  });
}

export async function saveAnamnesisTemplates(
  ctx: TemplateActorContext,
  input: AnamnesisTemplateInput[],
  store: MentalistyStore = getStore(),
): Promise<AnamnesisTemplateDoc[]> {
  await assertOrgMember(ctx, store);

  const parsed = saveAnamnesisTemplatesSchema.parse(input);
  const now = new Date().toISOString();

  // Guarantee exactly one default template
  const defaultIdx = Math.max(
    0,
    parsed.findIndex((t) => t.isDefault),
  );

  const normalized: AnamnesisTemplateDoc[] = parsed.map((t, idx) => ({
    id: t.id.trim(),
    name: t.name.trim(),
    audience: t.audience,
    description: t.description?.trim() || null,
    isDefault: idx === defaultIdx,
    questions: sanitizeQuestions(t.questions),
    updatedAt: now,
  }));

  const defaultTemplate = pickDefaultAnamnesisTemplate(normalized);

  await store.updateDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
    {
      anamnesisTemplates: normalized,
      defaultAnamnesisSchema: defaultTemplate.questions,
      updatedAt: now,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "ANAMNESIS_TEMPLATES_UPDATED",
      resourceType: "organization_settings",
      resourceId: ctx.organizationId,
      metadata: {
        templatesCount: normalized.length,
        defaultTemplateId: defaultTemplate.id,
        defaultQuestionsCount: defaultTemplate.questions.length,
      },
    },
    store,
  );

  return normalized;
}

export async function saveEvolutionTemplates(
  ctx: TemplateActorContext,
  input: EvolutionTemplateInput[],
  store: MentalistyStore = getStore(),
): Promise<EvolutionTemplateDoc[]> {
  await assertOrgMember(ctx, store);

  const parsed = saveEvolutionTemplatesSchema.parse(input);
  const now = new Date().toISOString();

  const normalized: EvolutionTemplateDoc[] = parsed.map((t) => ({
    id: t.id.trim(),
    name: t.name.trim(),
    approach: t.approach,
    description: t.description?.trim() || null,
    defaultRecordType: t.defaultRecordType,
    defaultProcedures: t.defaultProcedures?.trim() || null,
    contentTemplate: t.contentTemplate.trim(),
    isFavorite: Boolean(t.isFavorite),
    updatedAt: now,
  }));

  await store.updateDoc<OrganizationSettingsDoc>(
    `organizations/${ctx.organizationId}/settings/default`,
    {
      evolutionTemplates: normalized,
      updatedAt: now,
    },
  );

  await auditLog(
    {
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      action: "EVOLUTION_TEMPLATES_UPDATED",
      resourceType: "organization_settings",
      resourceId: ctx.organizationId,
      metadata: {
        templatesCount: normalized.length,
        favoritesCount: normalized.filter((t) => t.isFavorite).length,
      },
    },
    store,
  );

  return normalized;
}

export async function resetAnamnesisTemplatesToDefaults(
  ctx: TemplateActorContext,
  store: MentalistyStore = getStore(),
): Promise<AnamnesisTemplateDoc[]> {
  const defaults = buildDefaultAnamnesisTemplates(new Date().toISOString());
  return saveAnamnesisTemplates(
    ctx,
    defaults.map((t) => ({
      id: t.id,
      name: t.name,
      audience: t.audience,
      description: t.description ?? null,
      isDefault: t.isDefault,
      questions: t.questions.map((q) => ({
        id: q.id,
        label: q.label,
        type: q.type ?? "long_text",
        placeholder: q.placeholder ?? "",
        required: Boolean(q.required),
        options: q.options,
      })),
    })),
    store,
  );
}

export async function resetEvolutionTemplatesToDefaults(
  ctx: TemplateActorContext,
  store: MentalistyStore = getStore(),
): Promise<EvolutionTemplateDoc[]> {
  const defaults = buildDefaultEvolutionTemplates(new Date().toISOString());
  return saveEvolutionTemplates(
    ctx,
    defaults.map((t) => ({
      id: t.id,
      name: t.name,
      approach: t.approach,
      description: t.description ?? null,
      defaultRecordType: t.defaultRecordType,
      defaultProcedures: t.defaultProcedures ?? null,
      contentTemplate: t.contentTemplate,
      isFavorite: Boolean(t.isFavorite),
    })),
    store,
  );
}
