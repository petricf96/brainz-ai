import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { AuditWriter } from "./application/audit-writer";

@Module({
  imports: [DatabaseModule],
  providers: [AuditWriter],
  exports: [AuditWriter],
})
export class AuditModule {}
