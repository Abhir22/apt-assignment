import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';
import { POSTGRES_POOL } from './postgres.constants';

@Injectable()
export class PostgresPoolShutdown implements OnApplicationShutdown {
  private readonly logger = new Logger(PostgresPoolShutdown.name);

  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end().catch((error: Error) => {
      this.logger.warn(`Failed to close PostgreSQL pool cleanly: ${error.message}`);
    });
  }
}
