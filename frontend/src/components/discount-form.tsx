import { useMutation } from "@tanstack/react-query";
import { BadgePercent, X } from "lucide-react";
import { type DiscountCheck, post } from "../api";
import { rupees } from "../format";
import { ErrorNote, Field, formValues } from "../ui";
import { Button } from "./button";

type DiscountFormProps = {
  showId: number;
  applied: DiscountCheck | null;
  onChange: (discount: DiscountCheck | null) => void;
};

/** Where a customer enters a code. The price only changes once the site has accepted it. */
export function DiscountForm({ showId, applied, onChange }: DiscountFormProps) {
  const check = useMutation({
    mutationFn: ({ code }: Record<string, string>) =>
      post<DiscountCheck>("/discounts/check", { screening_id: showId, code }),
    onSuccess: onChange,
  });
  if (applied) {
    return (
      <p role="status" className="flex items-center gap-3 rounded-md border border-dashed border-input py-1 pr-1 pl-3">
        <BadgePercent className="size-5 shrink-0 text-link" aria-hidden="true" />
        <span className="flex-1">
          <strong className="font-medium">{applied.code}</strong> takes {rupees(applied.discount)} off
        </span>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Remove code" onClick={() => onChange(null)}>
          <X />
        </Button>
      </p>
    );
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        check.mutate(formValues(event.currentTarget));
      }}
    >
      <div className="flex items-end gap-2">
        <Field
          className="min-w-0 flex-1"
          label="Discount code (optional)"
          name="code"
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          required
        />
        <Button variant="outline" className="min-h-11 md:min-h-10" disabled={check.isPending}>
          Apply
        </Button>
      </div>
      <ErrorNote error={check.error} />
    </form>
  );
}
