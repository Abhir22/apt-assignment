import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { OrderChangeEvent } from '../orders/order.entity';
import { OrdersGateway } from './orders.gateway';

export const LOCAL_REALTIME_PUBLISHER = Symbol('LOCAL_REALTIME_PUBLISHER');
export const REALTIME_PUBLISHER = Symbol('REALTIME_PUBLISHER');

export interface RealtimePublisher {
  publish(event: OrderChangeEvent): Promise<void>;
}

@Injectable()
export class RedisRealtimePublisher implements RealtimePublisher, OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RedisRealtimePublisher.name);
  private readonly channel = process.env.REDIS_CHANNEL ?? 'orders_realtime';
  private publisher?: Redis;
  private subscriber?: Redis;

  constructor(private readonly gateway: OrdersGateway) {}

  async onModuleInit(): Promise<void> {
    if (process.env.REALTIME_TRANSPORT !== 'redis') {
      return;
    }

    const options = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      lazyConnect: true,
      maxRetriesPerRequest: 3
    };

    this.publisher = new Redis(options);
    this.subscriber = new Redis(options);

    this.subscriber.on('message', (_channel, payload) => this.handleRedisMessage(payload));

    await Promise.all([this.publisher.connect(), this.subscriber.connect()]);
    await this.subscriber.subscribe(this.channel);
    this.logger.log(`Redis realtime bridge enabled on "${this.channel}"`);
  }

  async publish(event: OrderChangeEvent): Promise<void> {
    if (!this.publisher) {
      await this.gateway.publish(event);
      return;
    }

    await this.publisher.publish(this.channel, JSON.stringify(event));
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([
      this.publisher?.quit().catch((error: Error) => this.logger.warn(`Redis publisher close failed: ${error.message}`)),
      this.subscriber
        ?.quit()
        .catch((error: Error) => this.logger.warn(`Redis subscriber close failed: ${error.message}`))
    ]);
  }

  private handleRedisMessage(payload: string): void {
    try {
      const event = JSON.parse(payload) as OrderChangeEvent;
      void this.gateway.publish(event);
    } catch (error) {
      this.logger.error(`Invalid Redis realtime payload: ${(error as Error).message}`);
    }
  }
}
