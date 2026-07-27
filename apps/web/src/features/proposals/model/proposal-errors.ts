import { isApiError } from "@/api/errors/api-error";
import {
  isReviewConcurrencyConflict,
  proposalReviewErrorMessage,
} from "@/features/proposals/model/proposal-presentation";

export function mapProposalMutationError(error: unknown): {
  message: string;
  isConcurrencyConflict: boolean;
} {
  if (isApiError(error)) {
    return {
      message: proposalReviewErrorMessage(error.code, error.message),
      isConcurrencyConflict: isReviewConcurrencyConflict(error.code),
    };
  }

  return {
    message: "Could not complete this review.",
    isConcurrencyConflict: false,
  };
}
