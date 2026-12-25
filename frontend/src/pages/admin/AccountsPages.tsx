import { keepPreviousData, useMutation, type UseQueryResult, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Users } from "lucide-react";
import { useSearchParams } from "react-router";
import { type AgencyAccount, type Page, put, queries, type UserAccount } from "../../api";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Badge } from "../../components/badge";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { plural, rupees } from "../../format";
import { ConfirmButton, ErrorNote, Field, formValues, Loaded, useAnnounce } from "../../ui";

function useSearch() {
  const [params, setParams] = useSearchParams();
  const words = params.get("q") ?? "";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  const go = (q: string, to = 1) => setParams({ ...(q && { q }), ...(to > 1 && { page: String(to) }) });
  return { words, page, go };
}
type SearchState = ReturnType<typeof useSearch>;

export function UsersPage() {
  const search = useSearch();
  const users = useQuery({ ...queries.adminUsers(search.words, search.page), placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader title="Users" about="People who book tickets" />
      <Accounts
        kind="users"
        query={users}
        search={search}
        facts={(user: UserAccount) => `${plural(user.bookings, "booking")}, ${rupees(user.spent)} spent`}
        warning="They are logged out at once and cannot log in. Tickets they already have stay valid."
      />
    </>
  );
}

export function AgenciesPage() {
  const search = useSearch();
  const agencies = useQuery({ ...queries.adminAgencies(search.words, search.page), placeholderData: keepPreviousData });
  return (
    <>
      <AgencyHeader title="Agencies" about="Companies that run theaters" />
      <Accounts
        kind="agencies"
        query={agencies}
        search={search}
        facts={(agency: AgencyAccount) =>
          `${plural(agency.theaters, "theater")}, ${plural(agency.bookings, "booking")}, ${rupees(agency.revenue)} in sales`
        }
        warning="They are logged out at once, and their shows go off sale. Tickets already sold are kept, and customers can cancel them for a refund. The agency cannot check in tickets while it is blocked."
      />
    </>
  );
}

type AccountsProps<T> = {
  kind: "users" | "agencies";
  query: UseQueryResult<Page<T>>;
  search: SearchState;
  facts: (account: T) => string;
  warning: string; // what blocking does
};

function Accounts<T extends UserAccount | AgencyAccount>({ kind, query, search, facts, warning }: AccountsProps<T>) {
  const { words, page, go } = search;
  return (
    <div className="space-y-6">
      <form
        role="search"
        key={words}
        className="flex max-w-lg items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          go(formValues(event.currentTarget).q?.trim() ?? "");
        }}
      >
        <Field className="min-w-0 flex-1" label="Name or email" name="q" type="search" defaultValue={words} maxLength={255} />
        <Button variant="outline" className="min-h-11 md:min-h-10">
          <Search aria-hidden="true" /> Search
        </Button>
      </form>
      <Loaded query={query}>
        {({ total, page_size, found }) => {
          const pages = Math.max(1, Math.ceil(total / page_size));
          return (
            <>
              <p role="status" className="text-sm text-muted-foreground">
                {kind === "users" ? plural(total, "user") : plural(total, "agency", "agencies")}
                {words && ` matching “${words}”`}
              </p>
              {found.length === 0 && (
                <Nothing icon={Users} title="Nobody found">
                  {words ? "Try part of the name or email." : "Accounts appear here once people sign up."}
                </Nothing>
              )}
              <ul className="space-y-3">
                {found.map((account) => (
                  <li key={account.id}>
                    <Card data-testid="account" className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
                      <div className="min-w-0 flex-1 basis-56">
                        <h2 className="flex flex-wrap items-center gap-2 font-semibold wrap-anywhere">
                          {account.name}
                          {account.blocked_at && <Badge className="bg-red-700 text-white">Blocked</Badge>}
                        </h2>
                        <p className="text-sm wrap-anywhere text-muted-foreground">{account.email}</p>
                      </div>
                      <p className="text-sm">{facts(account)}</p>
                      <div className="ml-auto">
                        <BlockButton kind={kind} account={account} warning={warning} />
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
              {pages > 1 && (
                <nav aria-label="Pages" className="flex items-center justify-between gap-4">
                  <Button variant="outline" className="min-h-10" disabled={page <= 1} onClick={() => go(words, page - 1)}>
                    Previous
                  </Button>
                  <span className="text-sm">Page {page} of {pages}</span>
                  <Button variant="outline" className="min-h-10" disabled={page >= pages} onClick={() => go(words, page + 1)}>
                    Next
                  </Button>
                </nav>
              )}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}

type BlockButtonProps = { kind: "users" | "agencies"; account: UserAccount | AgencyAccount; warning: string };

function BlockButton({ kind, account, warning }: BlockButtonProps) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const setBlocked = async (blocked: boolean) => {
    await put(`/admin/${kind}/${account.id}`, { blocked });
    await client.invalidateQueries({ queryKey: ["admin"] });
  };
  const unblock = useMutation({
    mutationFn: () => setBlocked(false),
    onSuccess: () => announce(`${account.name} is unblocked`),
  });
  if (!account.blocked_at) {
    return (
      <ConfirmButton
        label="Block"
        name={`Block ${account.name}`}
        question={`Block ${account.name}?`}
        explanation={`${warning} You can unblock them at any time.`}
        action="Block"
        keep="Go back"
        done={`${account.name} is blocked`}
        run={() => setBlocked(true)}
      />
    );
  }
  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        className="min-h-10"
        aria-label={`Unblock ${account.name}`}
        disabled={unblock.isPending}
        onClick={() => unblock.mutate()}
      >
        Unblock
      </Button>
      <ErrorNote error={unblock.error} />
    </div>
  );
}
