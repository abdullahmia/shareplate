import 'reflect-metadata';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyMultipart from '@fastify/multipart';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { MAX_DOCUMENT_SIZE_BYTES } from '@shareplate/common';
import { AppModule } from './app.module';
import { buildCorsOptions } from './config/cors.config';
import { loadEnvConfig } from './config/env.config';

async function bootstrap() {
  const env = loadEnvConfig();
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: env.NODE_ENV !== 'test' }),
  );

  app.setGlobalPrefix('api/v1');

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: false,
  });

  await app.register(fastifyCors, buildCorsOptions(env.CORS_ORIGIN));

  // Upper bound for any multipart upload; routes tighten limits per file kind (NFR-10)
  await app.register(fastifyMultipart, {
    limits: {
      fileSize: MAX_DOCUMENT_SIZE_BYTES,
      files: 1,
      fields: 10,
    },
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Shareplat API')
    .setDescription('Shareplat – Food Donation Coordination Platform REST API (v1.0)')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(env.PORT, '0.0.0.0');
}

void bootstrap();
