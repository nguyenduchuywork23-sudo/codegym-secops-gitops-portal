import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { Request, Response, NextFunction } from 'express';

export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('SEC-OPS & Compliance Portal API')
    .setDescription(
      'Shared Core & Domain API contracts for IAM, Sessions, Dynamic RBAC, Resource ACL, Polymorphic Approval Engine, Unified Storage/Versioning, and Global Audit Logs.',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addCookieAuth('secops_refresh_token')
    .build();

  return SwaggerModule.createDocument(app, config);
}

export function setupOpenApi(app: INestApplication): OpenAPIObject {
  const document = buildOpenApiDocument(app);
  const httpAdapter = app.getHttpAdapter();
  const instance = httpAdapter.getInstance();

  // Direct JSON endpoints for downstream programmatic consumers
  instance.get('/api/docs/openapi.json', (_req: Request, res: Response) => {
    res.json(document);
  });
  instance.get('/api/docs/json', (_req: Request, res: Response) => {
    res.json(document);
  });

  // Content negotiation on /api/docs: serve OpenAPI JSON when Accept: application/json or ?format=json,
  // while still serving interactive Swagger UI for browser navigation.
  instance.use('/api/docs', (req: Request, res: Response, next: NextFunction) => {
    const isRootDocsPath = req.path === '/' || req.path === '';
    const formatJson = req.query?.format === 'json' || req.query?.json === '1';
    const acceptHeader = (req.headers.accept ?? '').toLowerCase();
    const wantsJsonOnly =
      acceptHeader.includes('application/json') && !acceptHeader.includes('text/html');

    if (isRootDocsPath && (formatJson || wantsJsonOnly)) {
      res.json(document);
      return;
    }
    next();
  });

  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
    swaggerOptions: {
      persistAuthorization: true,
    },
  });

  return document;
}
