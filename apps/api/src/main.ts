import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { ConfigService } from "@nestjs/config";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";
import {
  AUTH_CONFIG,
  type AuthConfig,
} from "./modules/identity-organization/infrastructure/authentication/auth.config";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const authConfig = app.get<AuthConfig>(AUTH_CONFIG);

  const port = configService.get<number>("PORT", 3000);

  app.setGlobalPrefix("api");
  app.use(cookieParser());
  app.enableCors({
    origin: authConfig.allowedOrigins,
    credentials: true,
    allowedHeaders: ["Authorization", "Content-Type"],
  });
  app.enableShutdownHooks();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(port);
}

void bootstrap();
