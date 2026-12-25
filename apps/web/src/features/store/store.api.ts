import { adminRequest } from '@/lib/api/admin-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api';

import type {
  GcashSettings,
  GcashSettingsInput,
  StoreOrderingStatus,
} from '@caffeinawa/types';

export type { StoreOrderingStatus } from '@caffeinawa/types';

export async function getStoreOrdering(): Promise<StoreOrderingStatus> {
  const response = await fetch(`${API_URL}/store/ordering`, {
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Unable to check ordering availability. Please try again.');
  }

  return response.json() as Promise<StoreOrderingStatus>;
}

export function updateStoreOrdering(
  accessToken: string,
  acceptingOrders: boolean,
): Promise<StoreOrderingStatus> {
  return adminRequest<StoreOrderingStatus>(
    accessToken,
    '/admin/store/ordering',
    {
      method: 'PATCH',
      body: JSON.stringify({ acceptingOrders }),
    },
  );
}

export function getGcashSettings(accessToken: string): Promise<GcashSettings> {
  return adminRequest<GcashSettings>(accessToken, '/admin/store/gcash');
}

export function updateGcashSettings(
  accessToken: string,
  input: GcashSettingsInput,
): Promise<GcashSettings> {
  return adminRequest<GcashSettings>(accessToken, '/admin/store/gcash', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function uploadGcashQr(
  accessToken: string,
  file: File,
): Promise<GcashSettings> {
  return adminRequest<GcashSettings>(accessToken, '/admin/store/gcash/qr', {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type },
    signal: AbortSignal.timeout(30_000),
  });
}

export function removeGcashQr(accessToken: string): Promise<GcashSettings> {
  return adminRequest<GcashSettings>(accessToken, '/admin/store/gcash/qr', {
    method: 'DELETE',
  });
}
