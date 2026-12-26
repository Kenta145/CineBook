import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, Film, ShieldCheck } from "lucide-react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { type AccountKind, post, queries } from "../api";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { safeNext } from "../safeNext";
import { ErrorNote, Field, formValues, PageTitle } from "../ui";

export function AccountPage({ mode }: { mode: "login" | "register" }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const isLogin = mode === "login";
  const wanted = params.get("as");
  // Admins are not made on the site, so there is only a login for them.
  const kind: AccountKind = wanted === "agency" ? "agency" : wanted === "admin" && isLogin ? "admin" : "user";
  const isAgency = kind === "agency";
  const isAdmin = kind === "admin";

  const submit = useMutation({
    mutationFn: async ({ name = "", email = "", password = "", who = email }: Record<string, string>) => {
      if (!isLogin) await post(`/${kind}/register`, { [isAgency ? "name" : "username"]: name, email, password });
      await post(`/${kind}/login`, { email_or_username: who, password });
      return client.fetchQuery({ ...queries.session(), staleTime: 0 });
    },
    onSuccess: () => {
      client.removeQueries({ predicate: (query) => ["bookings", "refunds", "payment", "agency", "admin", "seats", "reviews", "profile"].includes(String(query.queryKey[0])) });
      navigate(safeNext(params.get("next"), isAdmin ? "/admin" : isAgency ? "/manage" : "/"), { replace: true });
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submit.mutate(formValues(event.currentTarget));
  };
  const chooseKind = (agency: boolean) => {
    submit.reset();
    setParams(
      (current) => {
        if (agency) current.set("as", "agency");
        else current.delete("as");
        current.delete("next"); // it belongs to the other kind of account
        return current;
      },
      { replace: true },
    );
  };

  const Icon = isAdmin ? ShieldCheck : isAgency ? Building2 : Film;
  const option = (agency: boolean, label: string) => (
    <label className="flex min-h-10 cursor-pointer items-center justify-center rounded-sm px-2 text-sm font-medium text-muted-foreground has-checked:bg-background has-checked:text-foreground has-focus-visible:ring-2 has-focus-visible:ring-link">
      <input type="radio" name="kind" className="sr-only" checked={isAgency === agency} onChange={() => chooseKind(agency)} />
      {label}
    </label>
  );
  return (
    <div className="container mx-auto flex max-w-md flex-col px-4 py-8 md:py-14">
      <Card className="space-y-6 p-6 md:p-8">
        <div className="space-y-2 text-center">
          <Icon className="mx-auto size-10 text-link" aria-hidden="true" />
          <PageTitle title={isLogin ? "Log in" : "Create an account"}>{isAdmin ? "Admin login" : isLogin ? "Welcome back" : "Create an account"}</PageTitle>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? "Look after the whole site" : isAgency ? "Manage your theaters, shows and sales" : "Book movies and keep your tickets in one place"}
          </p>
        </div>
        {!isAdmin && (
          <fieldset className="grid grid-cols-2 rounded-md bg-muted p-1">
            <legend className="sr-only">Type of account</legend>
            {option(false, "I book tickets")}
            {option(true, "I run theaters")}
          </fieldset>
        )}
        <form className="space-y-4" onSubmit={onSubmit} key={kind}>
          {isLogin ? (
            <Field label={isAdmin ? "Email" : isAgency ? "Email or agency name" : "Email or username"} name="who" autoComplete="username" required />
          ) : (
            <>
              <Field label={isAgency ? "Agency name" : "Username"} name="name" autoComplete={isAgency ? "organization" : "username"} maxLength={255} required />
              <Field label="Email" name="email" type="email" autoComplete="email" required />
            </>
          )}
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete={isLogin ? "current-password" : "new-password"}
            minLength={isLogin ? undefined : 8}
            hint={isLogin ? undefined : "At least 8 characters"}
            required
          />
          <ErrorNote error={submit.error} />
          <Button size="lg" className="min-h-11 w-full" disabled={submit.isPending}>
            {isLogin ? "Log in" : "Create account"}
          </Button>
        </form>
        {!isAdmin && <p className="text-center text-sm text-muted-foreground">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link className="font-medium text-link underline underline-offset-4" to={{ pathname: isLogin ? "/register" : "/login", search: params.toString() }}>
            {isLogin ? "Create an account" : "Log in"}
          </Link>
        </p>}
      </Card>
    </div>
  );
}
