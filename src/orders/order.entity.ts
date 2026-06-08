export const ORDER_STATUSES = ['pending', 'shipped', 'delivered'] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderChangeType = 'INSERT' | 'UPDATE' | 'DELETE';

export interface Order {
  id: number;
  customer_name: string;
  product_name: string;
  status: OrderStatus;
  updated_at: Date;
}

export interface OrderChangeEvent {
  event: OrderChangeType;
  data: Order;
}

export interface CreateOrderInput {
  customer_name: string;
  product_name: string;
  status?: OrderStatus;
}

export interface UpdateOrderInput {
  customer_name?: string;
  product_name?: string;
  status?: OrderStatus;
}
