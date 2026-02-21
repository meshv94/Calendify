/**
 * components/common/Input.jsx — Labelled input with inline error display.
 *
 * Forwarded ref so react-hook-form's register() works correctly.
 */

import { forwardRef } from 'react';

const Input = forwardRef(function Input({ label, error, ...props }, ref) {
  return (
    <div className="field">
      {label && <label className="field__label">{label}</label>}
      <input className={`field__input ${error ? 'field__input--error' : ''}`} ref={ref} {...props} />
      {error && <span className="field__error">{error}</span>}
    </div>
  );
});

export default Input;
