import { useState } from "react";
import { Button } from "@/ui/button";

type ProposalContentProps = {
  content: string;
};

export function ProposalContent({ content }: ProposalContentProps) {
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
    <section aria-labelledby="proposal-content-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          id="proposal-content-heading"
          className="text-[length:var(--text-label)] font-medium text-text-primary"
        >
          Proposed knowledge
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
        This content is proposed, not trusted Brain memory, until approved.
      </p>
    </section>
  );
}
