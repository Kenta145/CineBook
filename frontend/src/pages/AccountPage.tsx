import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { post, queries } from "../api";
import { safeNext } from "../safeNext";
import { ErrorNote, Field, formValues, PageTitle } from "../ui";

export function AccountPage({ mode }: { mode: "login" | "register" }) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const isAgency = params.get("as") === "agency";
  const kind = isAgency ? "agency" : "user";
  const isLogin = mode === "login";

  const submit = useMutation({
    mutationFn: async ({ name = "", email = "", password = "", who = email }: Record<string, string>) => {
      if (!isLogin) await post(`/${kind}/register`, { [isAgency ? "name" : "username"]: name, email, password });
      await post(`/${kind}/login`, { email_or_username: who, password });
      return client.fetchQuery({ ...queries.session(), staleTime: 0 });
    },
    onSuccess: () => {
      client.removeQueries({ predicate: (query) => ["bookings", "refunds", "payment", "agency", "seats"].includes(String(query.queryKey[0])) });
      navigate(safeNext(params.get("next"), isAgency ? "/manage/shows" : "/"), { replace: true });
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

  return (
    <div className="narrow stack">
      <PageTitle title={isLogin ? "Log in" : "Create an account"}>{isLogin ? "Log in" : "Create an account"}</PageTitle>
      <fieldset className="switch">
        <legend className="visually-hidden">Type of account</legend>
        <label>
          <input type="radio" name="kind" checked={!isAgency} onChange={() => chooseKind(false)} /> I book tickets
        </label>
        <label>
          <input type="radio" name="kind" checked={isAgency} onChange={() => chooseKind(true)} /> I run theaters
        </label>
      </fieldset>
      <form className="stack" onSubmit={onSubmit} key={kind}>
        {isLogin ? (
          <Field label={isAgency ? "Email or agency name" : "Email or username"} name="who" autoComplete="username" required />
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
        <button className="button" disabled={submit.isPending}>
          {isLogin ? "Log in" : "Create account"}
        </button>
      </form>
      <p>
        {isLogin ? "New here? " : "Already have an account? "}
        <Link to={{ pathname: isLogin ? "/register" : "/login", search: params.toString() }}>
          {isLogin ? "Create an account" : "Log in"}
        </Link>
      </p>
    </div>
  );
}
