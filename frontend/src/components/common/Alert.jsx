import React from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

const TYPES = {
  success: { box: "bg-ok-soft", icon: "text-ok", Icon: CheckCircle2 },
  error: { box: "bg-danger-soft", icon: "text-danger", Icon: AlertCircle },
  warning: { box: "bg-warn-soft", icon: "text-warn", Icon: AlertTriangle },
  info: { box: "bg-accent-soft", icon: "text-accent-text", Icon: Info },
};

export function Alert({ type = "error", children, action }) {
  const { box, icon, Icon } = TYPES[type];
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-4 py-3 ${box}`}
    >
      <Icon size={18} aria-hidden="true" className={`shrink-0 ${icon}`} />
      <div className="min-w-0 flex-1 basis-48">{children}</div>
      {action}
    </div>
  );
}
