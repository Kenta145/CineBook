import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageTitle } from "../ui";

/** The heading of an agency screen, with what can be done there. */
export const AgencyHeader = ({ title, about, action }: { title: string; about: string; action?: ReactNode }) => (
  <div className="mb-6 flex flex-wrap items-center justify-between gap-4 md:mb-8">
    <div className="space-y-1">
      <PageTitle title={title}>{title}</PageTitle>
      <p className="text-muted-foreground">{about}</p>
    </div>
    {action}
  </div>
);

export const Nothing = ({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 py-16 text-center">
    <Icon className="mb-2 size-14 text-muted-foreground" aria-hidden="true" />
    <h2 className="text-xl font-bold">{title}</h2>
    <p className="text-muted-foreground">{children}</p>
  </div>
);
