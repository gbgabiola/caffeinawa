import type { Order, PaginatedResponse } from '@caffeinawa/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

export async function getOrder(
  accessToken: string,
  orderId: string,
): Promise<Order> {
  const response = await fetch(
    `${API_URL}/orders/${encodeURIComponent(orderId)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error('Order not found.');
    }

    if (response.status === 401) {
      throw new Error('Authentication required.');
    }

    throw new Error('Unable to load order.');
  }

  return response.json();
}

export const ORDER_HISTORY_PAGE_SIZE = 10;

export async function getOrderPage(
  accessToken: string,
  page: number,
): Promise<PaginatedResponse<Order>> {
  const response = await fetch(
    `${API_URL}/orders?page=${page}&pageSize=${ORDER_HISTORY_PAGE_SIZE}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    throw new Error(
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : 'Unable to load your orders.',
    );
  }

  const body = (await response.json()) as PaginatedResponse<Order> | Order[];
  // An API deployed before paging ignores the parameters and returns every
  // order. Remove this once the API supports paging in production.
  if (Array.isArray(body)) {
    return {
      data: body,
      meta: {
        page: 1,
        pageSize: body.length,
        total: body.length,
        totalPages: 1,
      },
    };
  }
  return body;
}
