import type { OrderedDrink } from './drink.js';
import type { GcashPaymentState, PaymentProvider } from './payment.js';

export type OrderStatus =
  'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface OrderItem {
  coffeeId: string;
  drink?: OrderedDrink;
  quantity: number;
  unitPrice: number;
}

export interface Order {
  id: string;
  customerId: string;
  items: OrderItem[];
  status: OrderStatus;
  total: number;
  createdAt: string;
  contactPhone?: string;
  note?: string;
  payment?: OrderPayment;
}

export interface OrderPayment {
  provider: PaymentProvider;
  gcashState?: GcashPaymentState;
}
