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
import { SOURCE_PROCESSING_STATUS_FILTER_VALUES } from "../../application/sources/source-processing-status-filter";

function emptyToUndefined({ value }: { value: unknown }): unknown {
  if (typeof value === "string" && value.trim().length === 0) {
    return value;
  }

  return value;
}

export class ListSourcesQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["ACTIVE", "ARCHIVED"])
  status?: "ACTIVE" | "ARCHIVED";

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(["PLAIN_TEXT"])
  type?: "PLAIN_TEXT";

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  submittedById?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn([...SOURCE_PROCESSING_STATUS_FILTER_VALUES])
  processingStatus?: (typeof SOURCE_PROCESSING_STATUS_FILTER_VALUES)[number];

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
