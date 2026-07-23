import { Transform } from "class-transformer";
import { IsNotEmpty, MaxLength } from "class-validator";

export class CreateOrganizationRequest {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;
}
