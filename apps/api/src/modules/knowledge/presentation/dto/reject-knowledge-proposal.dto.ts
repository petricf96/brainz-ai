import { Transform } from "class-transformer";
import {
  IsISO8601,
  IsNotEmpty,
  IsString,
  MaxLength,
} from "class-validator";
import { MAX_REJECTION_REASON_LENGTH } from "../../application/knowledge-proposals/knowledge-proposal-review.rules";

export class RejectKnowledgeProposalDto {
  @IsString()
  @IsNotEmpty()
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_REJECTION_REASON_LENGTH)
  reason!: string;
}
