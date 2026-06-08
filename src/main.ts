import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);
  const port = Number(process.env.PORT ?? 3000);
  const corsOrigin = process.env.CORS_ORIGIN ?? '*';

  app.enableCors({ origin: corsOrigin === '*' ? true : corsOrigin.split(',') });
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.log(`NestJS app listening on port ${port}`);
}

void bootstrap();
