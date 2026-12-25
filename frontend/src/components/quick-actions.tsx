import { ChevronRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { Panel } from "./sales-report";

export function QuickActions({ actions }: { actions: [to: string, label: string, icon: LucideIcon][] }) {
  return (
    <Panel title="Quick actions">
      <ul className="space-y-3">
        {actions.map(([to, label, Icon]) => (
          <li key={to}>
            <Link to={to} className="hover-elevate flex min-h-11 items-center gap-3 rounded-md bg-muted px-4 py-2 text-sm font-medium">
              <Icon className="size-5 text-link" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
