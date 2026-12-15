import { ChartNoAxesCombined } from "lucide-react";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <ChartNoAxesCombined size={21} aria-hidden />
      </span>
      <span>
        Relay <small>CRM</small>
      </span>
    </div>
  );
}
