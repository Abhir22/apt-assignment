import { Module } from '@nestjs/common';
import { OrdersGateway } from './orders.gateway';
import { LOCAL_REALTIME_PUBLISHER } from './realtime-publisher';

@Module({
  providers: [
    OrdersGateway,
    {
      provide: LOCAL_REALTIME_PUBLISHER,
      useExisting: OrdersGateway
    }
  ],
  exports: [OrdersGateway, LOCAL_REALTIME_PUBLISHER]
})
export class WebsocketModule {}
