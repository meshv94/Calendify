/**
 * hooks/useAvailability.js — In-session slot state for the host's dashboard.
 *
 * The list is populated only from save (POST) API responses — no initial
 * GET is made. This means the list is empty on every page refresh, which
 * is the intended behaviour (offline / in-memory only).
 */

import { useState } from 'react';
import { availabilityApi } from '../api/availabilityApi';

export function useAvailability() {
  const [slots, setSlots] = useState([]);

  const createSlot = async (payload) => {
    // POST /api/availability → { success, message, data: slot }
    const res     = await availabilityApi.create(payload);
    const newSlot = res.data;
    setSlots((prev) => [...prev, newSlot]);
    return newSlot;
  };

  const removeSlot = async (id) => {
    await availabilityApi.remove(id);
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  return { slots, createSlot, removeSlot };
}
