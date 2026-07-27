import { useState } from "react";
import { Button } from "@/ui/button";

type MemoryContentProps = {
  content: string;
};

export function MemoryContent({ content }: MemoryContentProps) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-labelledby="memory-content-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="memory-content-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Memory content
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void onCopy()}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <div className="max-h-[min(70dvh,36rem)] overflow-auto rounded-[var(--radius-md)] border border-border bg-surface px-4 py-3">
        <pre className="max-w-3xl whitespace-pre-wrap break-words font-sans text-[length:var(--text-body)] leading-relaxed text-text-primary">
          {content}
        </pre>
      </div>
      <p className="text-[length:var(--text-caption)] text-text-muted">
        This is trusted Brain memory that passed human review.
      </p>
    </section>
  );
}
