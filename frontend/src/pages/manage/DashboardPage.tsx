import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Calendar, Film, ScanLine, Store } from "lucide-react";
import { useState } from "react";
import { queries } from "../../api";
import { AgencyHeader } from "../../components/agency-page";
import { QuickActions } from "../../components/quick-actions";
import { PeriodSelect, SalesReport } from "../../components/sales-report";
import { Loaded } from "../../ui";

export function DashboardPage() {
  const [days, setDays] = useState(30);
  const sales = useQuery({ ...queries.sales(days), refetchOnMount: "always", placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader
        title="Dashboard"
        about="How your theaters are doing"
        action={<PeriodSelect days={days} onChange={setDays} />}
      />
      <Loaded query={sales}>
        {(report) => (
          <SalesReport
            report={report}
            aside={
              <QuickActions
                actions={[
                  ["/manage/shows?add", "Add a show", Calendar],
                  ["/manage/movies", "Manage movies", Film],
                  ["/manage/theaters", "Set up theaters and screens", Store],
                  ["/manage/check-in", "Check in tickets", ScanLine],
                ]}
              />
            }
          />
        )}
      </Loaded>
    </>
  );
}
