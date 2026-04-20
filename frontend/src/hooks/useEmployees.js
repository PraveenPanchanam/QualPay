import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { useAuth } from './useAuth';

export function useEmployees() {
  const { tenant } = useAuth();
  const tenantId = tenant?.id || null;

  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchEmployees = useCallback(async () => {
    if (!tenantId) {
      setEmployees([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.get('/employees');
      setEmployees(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const addEmployee = useCallback(async (employeeData) => {
    const created = await api.post('/employees', employeeData);
    setEmployees((prev) => [...prev, created]);
    return created;
  }, []);

  const updateEmployee = useCallback(async (id, updates) => {
    const updated = await api.put(`/employees/${id}`, updates);
    setEmployees((prev) => prev.map((e) => (e.id === id ? updated : e)));
    return updated;
  }, []);

  const deleteEmployee = useCallback(async (id) => {
    await api.del(`/employees/${id}`);
    setEmployees((prev) => prev.filter((e) => e.id !== id));
  }, []);

  return {
    employees,
    loading,
    error,
    fetchEmployees,
    addEmployee,
    updateEmployee,
    deleteEmployee,
  };
}
