import { Transform } from "class-transformer";
import { IsNotEmpty, IsUUID, MaxLength } from "class-validator";

export class CreateBrainRequest {
  @IsUUID()
  organizationId!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.trim() : value,
  )
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;
}
