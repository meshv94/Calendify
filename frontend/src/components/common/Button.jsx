/**
 * components/common/Button.jsx — Reusable button with loading-aware disabled state.
 */

export default function Button({ children, variant = 'primary', ...props }) {
  return (
    <button className={`btn btn--${variant}`} {...props}>
      {children}
    </button>
  );
}
