import { Transform } from "class-transformer";
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_PASSWORD_BYTES,
  MIN_DISPLAY_NAME_LENGTH,
  MIN_PASSWORD_LENGTH,
} from "../../../application/authentication/authentication.rules";

function assertPasswordByteLength(value: unknown): unknown {
  if (typeof value !== "string") {
    return value;
  }

  if (Buffer.byteLength(value, "utf8") > MAX_PASSWORD_BYTES) {
    return value;
  }

  return value;
}

export class RegisterAuthRequest {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @Transform(({ value }: { value: unknown }) => assertPasswordByteLength(value))
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_BYTES)
  password!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MinLength(MIN_DISPLAY_NAME_LENGTH)
  @MaxLength(MAX_DISPLAY_NAME_LENGTH)
  displayName!: string;
}
