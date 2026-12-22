import React from "react";

export const SEVERITIES = [
  { id: "critical", label: "Critical", dot: "bg-[#E5484D]", badge: "bg-danger-soft text-danger" },
  { id: "high", label: "High", dot: "bg-[#F5A524]", badge: "bg-warn-soft text-warn" },
  { id: "medium", label: "Medium", dot: "bg-[#8B8FB0]", badge: "bg-sunken text-muted" },
];

export function SeverityBadge({ severity }) {
  const { label, dot, badge } = SEVERITIES.find((s) => s.id === severity);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-medium ${badge}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dot}`} /> {label}
    </span>
  );
}
