import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

const TYPES = {
  success: { color: "text-ok border-ok/40", Icon: CheckCircle2 },
  error: { color: "text-danger border-danger/40", Icon: AlertCircle },
  warning: { color: "text-warn border-warn/40", Icon: AlertTriangle },
  info: { color: "text-accent-text border-accent-text/40", Icon: Info },
};

export function Alert({ type = "error", children, action }) {
  const { color, Icon } = TYPES[type];
  return (
    <div role={type === "error" ? "alert" : "status"} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border bg-panel px-4 py-3 ${color}`}>
      <Icon size={20} aria-hidden="true" className="shrink-0" />
      <div className="min-w-0 flex-1 text-ink">{children}</div>
      {action}
    </div>
  );
}
