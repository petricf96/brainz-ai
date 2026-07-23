import type { KnowledgeProposalType, MemoryType } from "@prisma/client";

export function mapProposalTypeToMemoryType(
  type: KnowledgeProposalType,
): MemoryType {
  switch (type) {
    case "FACT":
      return "FACT";
    case "DECISION":
      return "DECISION";
    case "PROCEDURE":
      return "PROCEDURE";
    default: {
      const exhaustiveCheck: never = type;
      throw new Error(
        `Unsupported knowledge proposal type for Memory mapping: ${String(exhaustiveCheck)}`,
      );
    }
  }
}
