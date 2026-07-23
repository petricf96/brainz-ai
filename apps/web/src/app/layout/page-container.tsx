import type { ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export type PageContainerVariant = "standard" | "wide" | "focused";

const variantClass: Record<PageContainerVariant, string> = {
  standard: "mx-auto w-full max-w-5xl",
  wide: "mx-auto w-full max-w-[90rem]",
  focused: "mx-auto w-full max-w-2xl",
};

type PageContainerProps = {
  children: ReactNode;
  variant?: PageContainerVariant;
  className?: string;
};

/**
 * Responsive page content wrapper.
 * - standard: readable content pages
 * - wide: enterprise tables / dense working surfaces
 * - focused: narrow forms and review-adjacent flows
 */
export function PageContainer({
  children,
  variant = "standard",
  className,
}: PageContainerProps) {
  return (
    <div
      className={cn(
        "page-padding w-full pb-[max(var(--page-padding-y),env(safe-area-inset-bottom))]",
        variantClass[variant],
        className,
      )}
    >
      {children}
    </div>
  );
}
