import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'fs';
import { resolve } from 'path';
import { AppModule } from '../app.module';
import { buildOpenApiDocument } from '../openapi';

async function exportOpenApi() {
  process.env.SKIP_DB_CONNECT = 'true';
  process.env.SKIP_REDIS_CONNECT = 'true';
  process.env.SKIP_MINIO_INIT = 'true';

  const app = await NestFactory.create(AppModule, { logger: ['error'] });
  app.setGlobalPrefix('api');

  const document = buildOpenApiDocument(app);
  const apiOutPath = resolve(__dirname, '../../openapi.json');
  const rootOutPath = resolve(__dirname, '../../../../openapi.json');

  writeFileSync(apiOutPath, JSON.stringify(document, null, 2), 'utf8');
  writeFileSync(rootOutPath, JSON.stringify(document, null, 2), 'utf8');

  console.log(`✅ OpenAPI specification exported to:\n  - ${apiOutPath}\n  - ${rootOutPath}`);
  await app.close();
}

exportOpenApi().catch((err) => {
  console.error('❌ Failed to export OpenAPI specification:', err);
  process.exit(1);
});
