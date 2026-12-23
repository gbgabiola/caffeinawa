import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import FormField from './FormField';
import PasswordInput from './PasswordInput';

describe('PasswordInput', () => {
  it('shows and hides the typed password without submitting the form', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <form onSubmit={onSubmit}>
        <FormField htmlFor="password" label="Password">
          <PasswordInput id="password" autoComplete="current-password" />
        </FormField>
      </form>,
    );
    const input = screen.getByLabelText('Password');
    await user.type(input, 'Secret123!');
    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    expect(input).toHaveValue('Secret123!');
    expect(input).toHaveAttribute('spellcheck', 'false');

    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('reveals only its own field', async () => {
    render(
      <>
        <PasswordInput id="first" aria-label="First" />
        <PasswordInput id="second" aria-label="Second" />
      </>,
    );
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Show password' })[0]!,
    );

    expect(screen.getByLabelText('First')).toHaveAttribute('type', 'text');
    expect(screen.getByLabelText('Second')).toHaveAttribute('type', 'password');
  });

  it('disables the button with the field', () => {
    render(<PasswordInput id="password" aria-label="Password" disabled />);

    expect(
      screen.getByRole('button', { name: 'Show password' }),
    ).toBeDisabled();
  });
});
