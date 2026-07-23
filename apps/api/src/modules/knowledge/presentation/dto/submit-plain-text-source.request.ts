import { Transform } from "class-transformer";
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from "class-validator";
import {
  MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH,
  MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH,
} from "../../application/submit-plain-text-source/submit-plain-text-source.rules";

export class SubmitPlainTextSourceRequest {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null) {
      return undefined;
    }

    if (typeof value !== "string") {
      return value;
    }

    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PLAIN_TEXT_SOURCE_TITLE_LENGTH)
  title?: string | null;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PLAIN_TEXT_SOURCE_CONTENT_LENGTH)
  content!: string;
}
