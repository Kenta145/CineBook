import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BadgePercent, Building2, Users } from "lucide-react";
import { useState } from "react";
import { queries } from "../../api";
import { AgencyHeader } from "../../components/agency-page";
import { QuickActions } from "../../components/quick-actions";
import { Panel, PeriodSelect, SalesReport, SalesTable } from "../../components/sales-report";
import { plural, rupees } from "../../format";
import { Loaded } from "../../ui";

export function AdminReportPage() {
  const [days, setDays] = useState(30);
  const query = useQuery({ ...queries.adminReport(days), refetchOnMount: "always", placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader
        title="Report"
        about="All agencies together"
        action={<PeriodSelect days={days} onChange={setDays} />}
      />
      <Loaded query={query}>
        {(report) => (
          <SalesReport
            report={report}
            aside={
              <QuickActions
                actions={[
                  ["/admin/users", plural(report.user_count, "user"), Users],
                  ["/admin/agencies", plural(report.agency_count, "agency", "agencies"), Building2],
                  ["/admin/discounts", `Discounts: ${rupees(report.discounts)} given`, BadgePercent],
                ]}
              />
            }
          >
            <Panel title="Sales by agency" wide>
              {report.agencies.length > 0 ? (
                <SalesTable first="Agency" rows={report.agencies.map((row) => [row.name, row.tickets, row.revenue])} />
              ) : (
                <p className="text-muted-foreground">No sales in this period.</p>
              )}
            </Panel>
          </SalesReport>
        )}
      </Loaded>
    </>
  );
}
