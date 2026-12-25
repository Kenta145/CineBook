import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgePercent, Plus } from "lucide-react";
import { useState } from "react";
import { type Discount, post, put, queries } from "../../api";
import { AgencyHeader, Nothing } from "../../components/agency-page";
import { Badge } from "../../components/badge";
import { Button } from "../../components/button";
import { Card } from "../../components/card";
import { longDate, nowInIndia, plural, rupees } from "../../format";
import { Dialog, ErrorNote, Field, formValues, Loaded, selectStyle, useAnnounce } from "../../ui";

export function DiscountsPage() {
  const discounts = useQuery({ ...queries.discounts(), refetchOnMount: "always" });
  const [adding, setAdding] = useState(false);
  return (
    <>
      <AgencyHeader
        title="Discounts"
        about="Codes customers can enter at checkout, once each"
        action={
          <Button className="min-h-11" onClick={() => setAdding(true)}>
            <Plus /> Add discount
          </Button>
        }
      />
      <Loaded query={discounts}>
        {(all) =>
          all.length > 0 ? (
            <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {all.map((discount) => (
                <li key={discount.discount_id}>
                  <DiscountCard discount={discount} />
                </li>
              ))}
            </ul>
          ) : (
            <Nothing icon={BadgePercent} title="No discounts yet">
              Add a code, then share it with your customers.
            </Nothing>
          )
        }
      </Loaded>
      {adding && <AddDiscount onClose={() => setAdding(false)} />}
    </>
  );
}

/** Why a code does or does not work today. */
function state({ active, starts_on, ends_on, max_uses, uses }: Discount) {
  const today = nowInIndia().slice(0, 10);
  if (!active) return "Off";
  if (ends_on && ends_on < today) return "Ended";
  if (max_uses && uses >= max_uses) return "Used up";
  if (starts_on && starts_on > today) return "Not started";
  return "On";
}

function dates({ starts_on, ends_on }: Discount) {
  if (starts_on && ends_on) return `${longDate(starts_on)} to ${longDate(ends_on)}`;
  if (starts_on) return `From ${longDate(starts_on)}`;
  if (ends_on) return `Until ${longDate(ends_on)}`;
  return "No end date";
}

function DiscountCard({ discount }: { discount: Discount }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const { code, percent, amount, active, uses, max_uses, given } = discount;
  const status = state(discount);
  const change = useMutation({
    mutationFn: () => put(`/admin/discounts/${discount.discount_id}`, { active: !active }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["admin"] });
      announce(`${code} is ${active ? "off" : "on"}`);
    },
  });
  return (
    <Card data-testid="discount" className="space-y-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-lg font-semibold">{code}</span>
          <Badge variant={status === "On" ? "default" : "secondary"}>{status}</Badge>
        </h2>
        <Button
          variant="outline"
          className="min-h-10"
          aria-label={`Turn ${active ? "off" : "on"} ${code}`}
          disabled={change.isPending}
          onClick={() => change.mutate()}
        >
          Turn {active ? "off" : "on"}
        </Button>
      </div>
      <p className="font-medium">{percent ? `${percent}% off` : `${rupees(amount!)} off`}</p>
      <p className="text-sm text-muted-foreground">
        {dates(discount)}. Used {max_uses ? `${uses} of ${plural(max_uses, "time")}` : plural(uses, "time")}, {rupees(given)} given.
      </p>
      <ErrorNote error={change.error} />
    </Card>
  );
}

function AddDiscount({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const [kind, setKind] = useState<"percent" | "amount">("percent");
  const add = useMutation({
    mutationFn: (values: Record<string, string>) => post("/admin/discounts", values),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["admin"] });
      announce("Discount added");
      onClose();
    },
  });
  const today = nowInIndia().slice(0, 10);
  return (
    <Dialog title="Add a discount" onClose={onClose}>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate(formValues(event.currentTarget));
        }}
      >
        <Field
          label="Code"
          name="code"
          minLength={3}
          maxLength={20}
          pattern="[A-Za-z0-9]+"
          autoComplete="off"
          autoCapitalize="characters"
          hint="3 to 20 letters and digits, like DIWALI20"
          required
        />
        <div className="grid grid-cols-2 items-start gap-3">
          <label className="space-y-1.5 text-sm font-medium">
            <span className="block">Type</span>
            <select className={selectStyle} value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
              <option value="percent">Percent</option>
              <option value="amount">Rupees</option>
            </select>
          </label>
          {kind === "percent" ? (
            <Field key="percent" label="Percent off" name="percent" type="number" min={1} max={99} required />
          ) : (
            <Field key="amount" label="Rupees off" name="amount" type="number" min={1} step="0.01" inputMode="decimal" required />
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
          <Field label="First day (optional)" name="starts_on" type="date" />
          <Field label="Last day (optional)" name="ends_on" type="date" min={today} />
        </div>
        <Field
          label="Total uses (optional)"
          name="max_uses"
          type="number"
          min={1}
          hint="By all customers together. Each customer can use a code once."
        />
        <ErrorNote error={add.error} />
        <Button size="lg" className="min-h-11 w-full" disabled={add.isPending}>
          Add discount
        </Button>
      </form>
    </Dialog>
  );
}
