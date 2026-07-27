import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../infrastructure/database/database.module";
import { OutboxModule } from "../../infrastructure/outbox/outbox.module";
import { BrainAccessPolicy } from "./application/access/brain-access-policy";
import { CreateBrainUseCase } from "./application/create-brain/create-brain.use-case";
import { GetAccessibleBrainUseCase } from "./application/get-accessible-brain/get-accessible-brain.use-case";
import { ListAccessibleBrainsUseCase } from "./application/list-accessible-brains/list-accessible-brains.use-case";
import { OrganizationCreatedV1Handler } from "./integration/organization-created-v1.handler";
import { BrainManagementController } from "./presentation/brain-management.controller";

@Module({
  imports: [DatabaseModule, OutboxModule],
  controllers: [BrainManagementController],
  providers: [
    CreateBrainUseCase,
    ListAccessibleBrainsUseCase,
    GetAccessibleBrainUseCase,
    OrganizationCreatedV1Handler,
    BrainAccessPolicy,
  ],
  exports: [BrainAccessPolicy],
})
export class BrainManagementModule {}
