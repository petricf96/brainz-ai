import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";

// Not marked @Global(): only modules that need database access should import
// DatabaseModule explicitly until broader usage justifies a global provider.
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class DatabaseModule {}
