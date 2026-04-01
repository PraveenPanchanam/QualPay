import { useState, useCallback } from 'react';
import { api } from '../api/client';

export function useAuth() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [role, setRole] = useState(null);          // 'admin' | 'employee'
  const [roleName, setRoleName] = useState(null);
  const [privileges, setPrivileges] = useState({});
  const [employee, setEmployee] = useState(null);

  const login = useCallback(async (selectedRole, employeeId) => {
    try {
      const data = await api.post('/auth/login', {
        role: selectedRole,
        employeeId: employeeId || null,
      });
      setLoggedIn(true);
      setRole(data.role);
      setRoleName(data.roleName);
      setPrivileges(data.privileges || {});
      setEmployee(data.employee || null);
      return data;
    } catch (err) {
      console.error('Login failed:', err);
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    setLoggedIn(false);
    setRole(null);
    setRoleName(null);
    setPrivileges({});
    setEmployee(null);
  }, []);

  const hasAccess = useCallback(
    (feature) => !!privileges[feature],
    [privileges]
  );

  return {
    loggedIn,
    role,
    roleName,
    privileges,
    employee,
    login,
    logout,
    hasAccess,
  };
}
