import React from 'react';

/** Biển số đứng trước để dò theo cột, tên xe theo sau */
export const VehicleName: React.FC<{ name?: string }> = ({ name = '' }) => {
  const found = name.match(/^(.*) \(([^()]+)\)$/);
  if (!found) return <>{name}</>;
  return (
    <span className="flex items-start gap-2">
      <span className="cr-plate cr-plate--sm shrink-0">{found[2]}</span>
      <span className="min-w-0">{found[1]}</span>
    </span>
  );
};
