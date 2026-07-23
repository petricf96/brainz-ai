import { Transform, Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

function emptyToUndefined({ value }: { value: unknown }): unknown {
  if (typeof value === "string" && value.trim().length === 0) {
    return value;
  }

  return value;
}

export class ListMemoriesQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["ACTIVE", "ARCHIVED"])
  status?: "ACTIVE" | "ARCHIVED";

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["FACT", "DECISION", "PROCEDURE"])
  type?: "FACT" | "DECISION" | "PROCEDURE";

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  sourceId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  knowledgeProposalId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  createdById?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
