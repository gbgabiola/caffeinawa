import { OrderStatus, PaymentProvider, PaymentStatus } from '@prisma/client';
import type { Payment, Prisma } from '@prisma/client';
import type { GcashPaymentState, GcashPaymentSummary } from '@caffeinawa/types';

type StateFields = Pick<
  Payment,
  'status' | 'gcashReference' | 'gcashRejectedAt'
>;

export const GCASH_TO_CHECK = {
  provider: PaymentProvider.GCASH,
  status: PaymentStatus.PENDING,
  gcashReference: { not: null },
  order: { status: OrderStatus.PENDING },
} satisfies Prisma.PaymentWhereInput;

export function gcashState(
  payment: StateFields,
  orderStatus: OrderStatus,
): GcashPaymentState {
  if (payment.status === PaymentStatus.PAID) return 'paid';
  if (
    payment.status !== PaymentStatus.PENDING ||
    orderStatus !== OrderStatus.PENDING
  )
    return 'closed';
  if (payment.gcashReference) return 'checking';
  return payment.gcashRejectedAt ? 'not_found' : 'awaiting_payment';
}

export function gcashSummary(
  payment: StateFields & Pick<Payment, 'gcashSubmittedAt'>,
  orderStatus: OrderStatus,
): GcashPaymentSummary {
  return {
    state: gcashState(payment, orderStatus),
    ...(payment.gcashReference && { reference: payment.gcashReference }),
    ...(payment.gcashSubmittedAt && {
      submittedAt: payment.gcashSubmittedAt.toISOString(),
    }),
  };
}
