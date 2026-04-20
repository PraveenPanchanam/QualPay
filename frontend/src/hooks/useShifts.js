import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { useAuth } from './useAuth';

export function useShifts() {
  const { tenant } = useAuth();
  const tenantId = tenant?.id || null;

  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchShifts = useCallback(async () => {
    if (!tenantId) {
      setShifts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/shifts');
      setShifts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const createShift = useCallback(async (shiftData) => {
    const created = await api.post('/shifts', shiftData);
    setShifts((prev) => [...prev, created]);
    return created;
  }, []);

  const deleteShift = useCallback(async (id) => {
    await api.del(`/shifts/${id}`);
    setShifts((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const claimShift = useCallback(async (shiftId, employeeId) => {
    const updated = await api.put(`/shifts/${shiftId}/assign`, { employeeId });
    setShifts((prev) => prev.map((s) => (s.id === shiftId ? updated : s)));
    return updated;
  }, []);

  const dropShift = useCallback(async (shiftId) => {
    const updated = await api.put(`/shifts/${shiftId}/drop`, {});
    setShifts((prev) => prev.map((s) => (s.id === shiftId ? updated : s)));
    return updated;
  }, []);

  const approveShift = useCallback(async (shiftId) => {
    const updated = await api.put(`/shifts/${shiftId}/approve`, {});
    setShifts((prev) => prev.map((s) => (s.id === shiftId ? updated : s)));
    return updated;
  }, []);

  const rejectShift = useCallback(async (shiftId) => {
    const updated = await api.put(`/shifts/${shiftId}/reject`, {});
    setShifts((prev) => prev.map((s) => (s.id === shiftId ? updated : s)));
    return updated;
  }, []);

  return {
    shifts,
    loading,
    error,
    fetchShifts,
    createShift,
    deleteShift,
    claimShift,
    dropShift,
    approveShift,
    rejectShift,
  };
}
