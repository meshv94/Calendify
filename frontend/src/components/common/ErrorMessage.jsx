/**
 * components/common/ErrorMessage.jsx — Inline error banner.
 */

export default function ErrorMessage({ message }) {
  if (!message) return null;
  return (
    <div className="error-message" role="alert">
      {message}
    </div>
  );
}
