import { Transform } from "class-transformer";
import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
} from "../../../application/authentication/authentication.rules";

export class LoginRequestDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_BYTES)
  password!: string;
}
