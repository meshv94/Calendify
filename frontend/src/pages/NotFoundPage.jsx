/**
 * pages/NotFoundPage.jsx — Route: * (catch-all)
 */

import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="not-found">
      <h1>404</h1>
      <p>The page you&apos;re looking for doesn&apos;t exist.</p>
      <Link to="/">Go home</Link>
    </div>
  );
}
