/**
 * pages/DashboardPage.jsx — Route: /dashboard (protected)
 *
 * The host's control panel:
 *   - Create new availability windows
 *   - View existing slots and their booking links
 *   - Delete slots
 */

import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useAvailability } from '../hooks/useAvailability';
import AvailabilityForm from '../components/availability/AvailabilityForm';
import AvailabilityList from '../components/availability/AvailabilityList';
import ErrorMessage from '../components/common/ErrorMessage';

export default function DashboardPage() {
  const { user, logout }                   = useAuth();
  const { slots, createSlot, removeSlot }  = useAvailability();
  const [formError, setFormError]          = useState(null);

  const handleCreate = async (data) => {
    setFormError(null);
    try {
      await createSlot(data);
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="dashboard">
      <header className="dashboard__header">
        <h1>Welcome, {user?.name}</h1>
        <button onClick={logout}>Sign out</button>
      </header>

      <section className="dashboard__form">
        <h2>Add Availability</h2>
        {formError && <ErrorMessage message={formError} />}
        <AvailabilityForm onSubmit={handleCreate} />
      </section>

      <section className="dashboard__list">
        <h2>Your Availability Slots</h2>
        <AvailabilityList slots={slots} onDelete={removeSlot} />
      </section>
    </div>
  );
}
