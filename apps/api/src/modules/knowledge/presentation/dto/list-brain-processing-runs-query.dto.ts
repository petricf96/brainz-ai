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

export class ListBrainProcessingRunsQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["PENDING", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"])
  status?: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["SOURCE_SUBMITTED", "MANUAL_RETRY"])
  trigger?: "SOURCE_SUBMITTED" | "MANUAL_RETRY";

  @IsOptional()
  @IsUUID("4")
  sourceId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(120)
  provider?: string;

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
