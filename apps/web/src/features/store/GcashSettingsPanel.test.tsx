import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GcashSettings } from '@caffeinawa/types';

import GcashSettingsPanel from './GcashSettingsPanel';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@/components/auth/AuthProvider', () => ({
  useAuth: () => ({ accessToken: 'admin-token' }),
}));
vi.mock('./store.api', () => ({
  getGcashSettings: mocks.get,
  updateGcashSettings: mocks.update,
  uploadGcashQr: mocks.upload,
  removeGcashQr: mocks.remove,
}));

const settings: GcashSettings = {
  enabled: false,
  accountName: 'JU*N D.',
  accountNumber: '+639170000000',
  qrImage: null,
  updatedAt: null,
};
const view = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <GcashSettingsPanel />
    </QueryClientProvider>,
  );

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue(settings);
  mocks.update
    .mockReset()
    .mockImplementation((_token, input) =>
      Promise.resolve({ ...settings, ...input }),
    );
  mocks.upload
    .mockReset()
    .mockResolvedValue({ ...settings, qrImage: 'data:image/png;base64,AAAA' });
});

describe('GcashSettingsPanel', () => {
  it('turns GCash on only when the change is saved', async () => {
    const user = userEvent.setup();
    view();
    const offer = await screen.findByRole('checkbox', {
      name: 'Offer GCash at checkout',
    });
    expect(offer).not.toBeChecked();
    await user.click(offer);
    expect(mocks.update).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Save GCash details' }),
    );
    expect(await screen.findByText('GCash details saved.')).toBeInTheDocument();
    expect(mocks.update).toHaveBeenCalledWith('admin-token', {
      enabled: true,
      accountName: 'JU*N D.',
      accountNumber: '0917 000 0000',
    });
  });

  it('uploads a new QR code without losing unsaved details', async () => {
    const user = userEvent.setup();
    view();
    const name = await screen.findByRole('textbox', { name: 'Account name' });
    await user.clear(name);
    await user.type(name, 'Caffeinawa');
    const file = new File(['qr'], 'qr.png', { type: 'image/png' });
    await user.upload(screen.getByLabelText('Add QR code'), file);
    expect(
      await screen.findByRole('img', { name: 'Your current GCash QR code' }),
    ).toBeInTheDocument();
    expect(mocks.upload).toHaveBeenCalledWith('admin-token', file);
    expect(name).toHaveValue('Caffeinawa');
  });

  it('shows why the details could not be saved', async () => {
    mocks.update.mockRejectedValue(new Error('Add the account name.'));
    const user = userEvent.setup();
    view();
    await user.click(
      await screen.findByRole('checkbox', { name: 'Offer GCash at checkout' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Save GCash details' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Add the account name.',
    );
  });
});
