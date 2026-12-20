import React from 'react';
import { ManagementPortal } from './ManagementPortal';

interface AdminDashboardProps {
  currentUser?: any;
  onLogout?: () => void;
  onNavigateToStaff?: () => void;
  onBackToHome?: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentUser,
  onLogout,
  onNavigateToStaff,
  onBackToHome,
}) => {
  return (
    <ManagementPortal
      portalRole="ADMIN"
      currentUser={currentUser}
      onLogout={onLogout}
      onNavigateAlternatePortal={onNavigateToStaff}
      onBackToHome={onBackToHome}
    />
  );
};
