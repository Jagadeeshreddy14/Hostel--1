import React from 'react';
import { useAuth } from '../context/AuthContext';
import { AdminDashboardPage } from './AdminDashboardPage';
import { ResidentDashboardPage } from './ResidentDashboardPage';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const isResidentRole = (user?.roleName || user?.role) === 'RESIDENT';

  return isResidentRole ? <ResidentDashboardPage /> : <AdminDashboardPage />;
};
