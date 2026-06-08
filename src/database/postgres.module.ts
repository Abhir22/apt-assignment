import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';
import { PostgresListener } from './postgres.listener';
import { PostgresPoolShutdown } from './postgres-pool.shutdown';
import { POSTGRES_POOL } from './postgres.constants';
import {
  LOCAL_REALTIME_PUBLISHER,
  REALTIME_PUBLISHER,
  RealtimePublisher,
  RedisRealtimePublisher
} from '../websocket/realtime-publisher';
import { WebsocketModule } from '../websocket/websocket.module';

@Global()
@Module({
  imports: [WebsocketModule],
  providers: [
    {
      provide: POSTGRES_POOL,
      useFactory: () =>
        new Pool({
          host: process.env.POSTGRES_HOST ?? 'localhost',
          port: Number(process.env.POSTGRES_PORT ?? 5432),
          database: process.env.POSTGRES_DB ?? 'orders_db',
          user: process.env.POSTGRES_USER ?? 'orders_user',
          password: process.env.POSTGRES_PASSWORD ?? 'orders_password',
          max: Number(process.env.POSTGRES_POOL_MAX ?? 10),
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 10_000
        })
    },
    RedisRealtimePublisher,
    {
      provide: REALTIME_PUBLISHER,
      useFactory: (localPublisher: RealtimePublisher, redisPublisher: RedisRealtimePublisher): RealtimePublisher =>
        process.env.REALTIME_TRANSPORT === 'redis' ? redisPublisher : localPublisher,
      inject: [LOCAL_REALTIME_PUBLISHER, RedisRealtimePublisher]
    },
    PostgresPoolShutdown,
    PostgresListener
  ],
  exports: [POSTGRES_POOL, REALTIME_PUBLISHER]
})
export class DatabaseModule {}
