import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { OrderChangeEvent } from '../orders/order.entity';
import { RealtimePublisher } from './realtime-publisher';

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN === '*' ? true : process.env.CORS_ORIGIN?.split(',') ?? true
  }
})
export class OrdersGateway implements OnGatewayConnection, OnGatewayDisconnect, RealtimePublisher {
  @WebSocketServer()
  private server!: Server;

  private readonly logger = new Logger(OrdersGateway.name);

  handleConnection(@ConnectedSocket() client: Socket): void {
    this.logger.log(`WebSocket client connected: ${client.id}`);
    client.emit('connected', { message: 'Connected' });
  }

  handleDisconnect(@ConnectedSocket() client: Socket): void {
    this.logger.log(`WebSocket client disconnected: ${client.id}`);
  }

  async publish(event: OrderChangeEvent): Promise<void> {
    this.server.emit('orders:change', event);
  }
}
