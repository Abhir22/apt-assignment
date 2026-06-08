import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { POSTGRES_POOL } from '../database/postgres.constants';
import { CreateOrderInput, Order, ORDER_STATUSES, UpdateOrderInput } from './order.entity';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(@Inject(POSTGRES_POOL) private readonly pool: Pool) {}

  async findAll(): Promise<Order[]> {
    const result = await this.pool.query<Order>('SELECT * FROM orders ORDER BY id ASC');
    return result.rows;
  }

  async create(input: CreateOrderInput): Promise<Order> {
    this.assertRequiredString(input.customer_name, 'customer_name');
    this.assertRequiredString(input.product_name, 'product_name');
    this.assertValidStatus(input.status);

    const result = await this.pool.query<Order>(
      `
        INSERT INTO orders (customer_name, product_name, status)
        VALUES ($1, $2, COALESCE($3::order_status, 'pending'::order_status))
        RETURNING *
      `,
      [input.customer_name, input.product_name, input.status ?? null]
    );

    this.logger.log(`Created order ${result.rows[0].id}`);
    return result.rows[0];
  }

  async update(id: number, input: UpdateOrderInput): Promise<Order> {
    this.assertOptionalString(input.customer_name, 'customer_name');
    this.assertOptionalString(input.product_name, 'product_name');
    this.assertValidStatus(input.status);

    if (!input.customer_name && !input.product_name && !input.status) {
      throw new BadRequestException('At least one field must be provided');
    }

    const result = await this.pool.query<Order>(
      `
        UPDATE orders
        SET
          customer_name = COALESCE($2, customer_name),
          product_name = COALESCE($3, product_name),
          status = COALESCE($4::order_status, status)
        WHERE id = $1
        RETURNING *
      `,
      [id, input.customer_name ?? null, input.product_name ?? null, input.status ?? null]
    );

    if (!result.rows[0]) {
      throw new NotFoundException(`Order ${id} not found`);
    }

    this.logger.log(`Updated order ${id}`);
    return result.rows[0];
  }

  async remove(id: number): Promise<Order> {
    const result = await this.pool.query<Order>('DELETE FROM orders WHERE id = $1 RETURNING *', [id]);

    if (!result.rows[0]) {
      throw new NotFoundException(`Order ${id} not found`);
    }

    this.logger.log(`Deleted order ${id}`);
    return result.rows[0];
  }

  private assertValidStatus(status?: string): void {
    if (status && !ORDER_STATUSES.includes(status as never)) {
      throw new BadRequestException(`status must be one of: ${ORDER_STATUSES.join(', ')}`);
    }
  }

  private assertRequiredString(value: unknown, fieldName: string): void {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${fieldName} is required`);
    }
  }

  private assertOptionalString(value: unknown, fieldName: string): void {
    if (value !== undefined && (typeof value !== 'string' || value.trim().length === 0)) {
      throw new BadRequestException(`${fieldName} must be a non-empty string`);
    }
  }
}
