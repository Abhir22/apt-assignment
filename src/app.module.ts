import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/postgres.module';
import { OrdersModule } from './orders/orders.module';
import { WebsocketModule } from './websocket/websocket.module';

@Module({
  imports: [DatabaseModule, WebsocketModule, OrdersModule]
})
export class AppModule {}
