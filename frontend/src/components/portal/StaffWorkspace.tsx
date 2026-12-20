import React from 'react';
import { ManagementPortal } from './ManagementPortal';

interface StaffWorkspaceProps {
  currentUser?: any;
  onLogout?: () => void;
  onNavigateToAdmin?: () => void;
  onBackToHome?: () => void;
}

export const StaffWorkspace: React.FC<StaffWorkspaceProps> = ({
  currentUser,
  onLogout,
  onNavigateToAdmin,
  onBackToHome,
}) => {
  return (
    <ManagementPortal
      portalRole="STAFF"
      currentUser={currentUser}
      onLogout={onLogout}
      onNavigateAlternatePortal={onNavigateToAdmin}
      onBackToHome={onBackToHome}
    />
  );
};
