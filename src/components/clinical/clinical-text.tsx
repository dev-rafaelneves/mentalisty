"use client";

import React from "react";
import { Bold, Heading2, Italic, List } from "lucide-react";

/**
 * Safely renders basic clinical text formatting (headings, bullet lists,
 * **bold**, *italic*) purely with React elements — zero dangerouslySetInnerHTML.
 */
function renderInlineSegments(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIndex = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${keyIndex++}`} className="font-semibold text-foreground">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${keyIndex++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function ClinicalRichText({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let blockKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const currentItems = listItems;
    listItems = [];
    blocks.push(
      <ul
        key={`ul-${blockKey++}`}
        className="list-disc pl-5 space-y-1.5 text-sm text-foreground/95 leading-[1.7] marker:text-primary/65"
      >
        {currentItems.map((item, idx) => (
          <li key={idx}>{renderInlineSegments(item)}</li>
        ))}
      </ul>,
    );
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      listItems.push(trimmed.slice(2));
      continue;
    }

    flushList();

    if (trimmed.startsWith("## ")) {
      blocks.push(
        <h4
          key={`h-${blockKey++}`}
          className="font-serif text-[15px] font-semibold text-foreground pt-1.5"
        >
          {renderInlineSegments(trimmed.slice(3))}
        </h4>,
      );
    } else if (trimmed === "") {
      blocks.push(<div key={`sp-${blockKey++}`} className="h-2" />);
    } else {
      blocks.push(
        <p
          key={`p-${blockKey++}`}
          className="text-sm text-foreground/95 leading-[1.7] whitespace-pre-wrap"
        >
          {renderInlineSegments(rawLine)}
        </p>,
      );
    }
  }

  flushList();

  return <div className={`space-y-1.5 ${className}`}>{blocks}</div>;
}

export function ClinicalFormattingToolbar({
  textareaRef,
  value,
  onChange,
  disabled,
  tone = "official",
}: {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  tone?: "official" | "private";
}) {
  function applyFormat(
    prefix: string,
    suffix: string,
    placeholder: string,
    linePrefix = false,
  ) {
    const el = textareaRef.current;
    if (!el) {
      onChange(
        `${value}${value.endsWith("\n") || !value ? "" : "\n"}${prefix}${placeholder}${suffix}`,
      );
      return;
    }

    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;

    let insertion = `${prefix}${selected}${suffix}`;
    if (linePrefix && start > 0 && value[start - 1] !== "\n") {
      insertion = `\n${insertion}`;
    }

    const next = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
    onChange(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + insertion.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  }

  const charCount = value.trim().length;
  const barClasses =
    tone === "private"
      ? "border-amber-300/70 bg-amber-50/55 dark:border-amber-800/60 dark:bg-amber-950/30"
      : "border-border bg-surface-muted/55";

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border border-b-0 px-2.5 py-1.5 ${barClasses}`}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => applyFormat("**", "**", "texto em negrito")}
          title="Negrito"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Bold className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Negrito</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => applyFormat("*", "*", "texto em itálico")}
          title="Itálico"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Italic className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Itálico</span>
        </button>
        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px bg-border/80 hidden sm:inline-block"
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => applyFormat("## ", "", "Subtítulo", true)}
          title="Subtítulo"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Heading2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Subtítulo</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => applyFormat("- ", "", "Item da lista", true)}
          title="Lista com marcadores"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-surface hover:text-foreground disabled:opacity-50 transition-colors cursor-pointer"
        >
          <List className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Lista</span>
        </button>
      </div>

      <span className="font-mono text-[11px] text-muted-foreground/80 tabular-nums px-1">
        {charCount} {charCount === 1 ? "caractere" : "caracteres"}
      </span>
    </div>
  );
}
