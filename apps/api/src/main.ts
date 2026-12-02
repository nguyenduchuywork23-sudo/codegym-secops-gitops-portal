import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { writeFileSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from './app.module';
import { setupOpenApi } from './openapi';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.use(cookieParser());
  app.setGlobalPrefix('api');

  const frontendUrl = configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
  app.enableCors({
    origin: [frontendUrl, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const openApiDoc = setupOpenApi(app);

  if (process.env.EXPORT_OPENAPI_ON_BOOT !== 'false') {
    try {
      const targetPath = resolve(process.cwd(), 'openapi.json');
      writeFileSync(targetPath, JSON.stringify(openApiDoc, null, 2), 'utf8');
    } catch {
      // Non-fatal if filesystem is read-only
    }
  }

  const port = Number(configService.get<string>('PORT', '4000'));
  await app.listen(port);
  console.log(`🚀 SEC-OPS API listening on http://localhost:${port}/api`);
  console.log(`📘 OpenAPI / Swagger available at http://localhost:${port}/api/docs`);
}

void bootstrap();
