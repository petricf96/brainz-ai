import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnv } from "./config/env.validation";
import { DatabaseModule } from "./infrastructure/database/database.module";
import { OutboxModule } from "./infrastructure/outbox/outbox.module";
import { HealthModule } from "./health/health.module";
import { AuditModule } from "./modules/audit/audit.module";
import { BrainManagementModule } from "./modules/brain-management/brain-management.module";
import { IdentityOrganizationModule } from "./modules/identity-organization/identity-organization.module";
import { KnowledgeModule } from "./modules/knowledge/knowledge.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    DatabaseModule,
    OutboxModule,
    AuditModule,
    HealthModule,
    IdentityOrganizationModule,
    BrainManagementModule,
    KnowledgeModule,
  ],
})
export class AppModule {}
