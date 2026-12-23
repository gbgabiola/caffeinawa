'use client';

import { useState, type ComponentProps } from 'react';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'> & {
  id: string;
};

export default function PasswordInput({
  id,
  className = '',
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      {/* A visible password is ordinary text, so keep it away from spell
          checkers, and hide Edge's own reveal button. */}
      <input
        {...props}
        id={id}
        type={visible ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        className={`${className} pr-20 [&::-ms-reveal]:hidden`}
      />

      <button
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-controls={id}
        disabled={disabled}
        onClick={() => setVisible((current) => !current)}
        className="absolute bottom-0 right-0 min-h-12 rounded-xl px-4 text-sm font-semibold text-cafe-accent hover:text-cafe-espresso disabled:opacity-50"
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
