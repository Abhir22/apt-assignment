import { Inject, Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Client, Notification } from 'pg';
import { REALTIME_PUBLISHER, RealtimePublisher } from '../websocket/realtime-publisher';
import { OrderChangeEvent } from '../orders/order.entity';

@Injectable()
export class PostgresListener implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(PostgresListener.name);
  private readonly channel = this.getChannelName();
  private client?: Client;
  private reconnectTimer?: NodeJS.Timeout;
  private shuttingDown = false;

  constructor(@Inject(REALTIME_PUBLISHER) private readonly realtimePublisher: RealtimePublisher) {}

  async onModuleInit(): Promise<void> {
    await this.connect();
  }

  async onApplicationShutdown(): Promise<void> {
    this.shuttingDown = true;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    if (this.client) {
      await this.client.end().catch((error: Error) => {
        this.logger.warn(`Failed to close PostgreSQL listener cleanly: ${error.message}`);
      });
    }
  }

  private async connect(): Promise<void> {
    const client = new Client({
      host: process.env.POSTGRES_HOST ?? 'localhost',
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      database: process.env.POSTGRES_DB ?? 'orders_db',
      user: process.env.POSTGRES_USER ?? 'orders_user',
      password: process.env.POSTGRES_PASSWORD ?? 'orders_password',
      keepAlive: true,
      connectionTimeoutMillis: 10_000
    });

    client.on('notification', (message) => void this.handleNotification(message));
    client.on('error', (error) => this.handleConnectionError(error));
    client.on('end', () => this.scheduleReconnect('PostgreSQL listener connection ended'));

    try {
      await client.connect();
      const isLeader = await this.acquireLeaderLockIfNeeded(client);

      if (!isLeader) {
        await client.end().catch(() => undefined);
        this.scheduleReconnect('Another instance is currently bridging PostgreSQL notifications');
        return;
      }

      await client.query(`LISTEN "${this.channel}"`);
      this.client = client;
      this.logger.log(`Listening for PostgreSQL notifications on "${this.channel}"`);
    } catch (error) {
      await client.end().catch(() => undefined);
      this.logger.error(`Failed to start PostgreSQL listener: ${(error as Error).message}`);
      this.scheduleReconnect('PostgreSQL listener startup failed');
    }
  }

  private async handleNotification(message: Notification): Promise<void> {
    if (!message.payload) {
      this.logger.warn('Received PostgreSQL notification without payload');
      return;
    }

    try {
      const event = JSON.parse(message.payload) as OrderChangeEvent;
      await this.realtimePublisher.publish(event);
      this.logger.debug(`Published order ${event.event} notification`);
    } catch (error) {
      this.logger.error(`Invalid PostgreSQL notification payload: ${(error as Error).message}`);
    }
  }

  private handleConnectionError(error: Error): void {
    if (!this.shuttingDown) {
      this.logger.error(`PostgreSQL listener error: ${error.message}`);
    }
  }

  private scheduleReconnect(reason: string): void {
    if (this.shuttingDown || this.reconnectTimer) {
      return;
    }

    this.logger.warn(`${reason}; reconnecting in 2 seconds`);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.connect();
    }, 2_000);
  }

  private getChannelName(): string {
    const channel = process.env.POSTGRES_CHANNEL ?? 'orders_changes';

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(channel)) {
      throw new Error(`Invalid PostgreSQL channel name: ${channel}`);
    }

    return channel;
  }

  private async acquireLeaderLockIfNeeded(client: Client): Promise<boolean> {
    if (process.env.REALTIME_TRANSPORT !== 'redis') {
      return true;
    }

    const lockKey = Number(process.env.POSTGRES_LISTENER_LOCK_KEY ?? 424242);
    const result = await client.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [lockKey]);
    const locked = result.rows[0]?.locked === true;

    if (locked) {
      this.logger.log(`Acquired PostgreSQL listener leadership lock ${lockKey}`);
    }

    return locked;
  }
}
