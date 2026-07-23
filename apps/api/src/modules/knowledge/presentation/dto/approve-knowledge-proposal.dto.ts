import { Transform } from "class-transformer";
import {
  IsISO8601,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import {
  MAX_APPROVE_CONTENT_LENGTH,
  MAX_APPROVE_TITLE_LENGTH,
} from "../../application/knowledge-proposals/knowledge-proposal-review.rules";

function trimIfString(value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

export class ApproveKnowledgeProposalDto {
  @IsString()
  @IsNotEmpty()
  @IsISO8601({ strict: true })
  expectedUpdatedAt!: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => trimIfString(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_APPROVE_TITLE_LENGTH)
  title?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }: { value: unknown }) => trimIfString(value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_APPROVE_CONTENT_LENGTH)
  content?: string;
}
