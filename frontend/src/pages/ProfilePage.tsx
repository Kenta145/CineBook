import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useRef } from "react";
import { type AccountKind, put, queries } from "../api";
import { Button } from "../components/button";
import { Card } from "../components/card";
import { ErrorNote, Field, formValues, Loaded, PageTitle, useAnnounce } from "../ui";

type EditableKind = Exclude<AccountKind, "admin">;

/** Where customers and agencies change their own details. */
export function ProfilePage({ kind }: { kind: EditableKind }) {
  const profile = useQuery({ ...queries.profile(kind), refetchOnMount: "always" });
  return (
    <div className={kind === "user" ? "container mx-auto max-w-xl space-y-6 px-4 py-6 md:py-10" : "max-w-xl space-y-6"}>
      <PageTitle title="Profile">Profile</PageTitle>
      <Loaded query={profile}>{(details) => <Details kind={kind} {...details} />}</Loaded>
      <Password kind={kind} />
    </div>
  );
}

function useSave(url: string, message: string) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const form = useRef<HTMLFormElement>(null);
  const save = useMutation({
    mutationFn: (values: Record<string, string>) => put(url, values),
    onSuccess: async () => {
      form.current
        ?.querySelectorAll<HTMLInputElement>("input[autocomplete$=password]")
        .forEach((input) => (input.value = ""));
      announce(message);
      await Promise.all(["session", "profile", "reviews"].map((key) => client.invalidateQueries({ queryKey: [key] })));
    },
  });
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    save.mutate(formValues(event.currentTarget));
  };
  return { save, form, onSubmit };
}

const CurrentPassword = () => (
  <Field label="Current password" name="current_password" type="password" autoComplete="current-password" required />
);

function Details({ kind, name, email }: { kind: EditableKind; name: string; email: string }) {
  const { save, form, onSubmit } = useSave(`/${kind}/profile`, "Profile saved");
  return (
    <Card className="p-4 md:p-6">
      <form ref={form} aria-label="Your details" className="space-y-4" onSubmit={onSubmit}>
        <h2 className="text-lg font-semibold">Your details</h2>
        <Field
          label={kind === "agency" ? "Agency name" : "Username"}
          name="name"
          autoComplete={kind === "agency" ? "organization" : "username"}
          maxLength={255}
          defaultValue={name}
          hint={kind === "user" ? "Shown with your reviews" : undefined}
          required
        />
        <Field label="Email" name="email" type="email" autoComplete="email" maxLength={255} defaultValue={email} required />
        <CurrentPassword />
        <ErrorNote error={save.error} />
        <Button className="min-h-11" disabled={save.isPending}>
          Save details
        </Button>
      </form>
    </Card>
  );
}

function Password({ kind }: { kind: EditableKind }) {
  const { save, form, onSubmit } = useSave(`/${kind}/password`, "Password changed");
  return (
    <Card className="p-4 md:p-6">
      <form ref={form} aria-label="Password" className="space-y-4" onSubmit={onSubmit}>
        <h2 className="text-lg font-semibold">Password</h2>
        <p className="text-sm text-muted-foreground">Changing it logs you out on all your other devices.</p>
        <CurrentPassword />
        <Field
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={256}
          hint="At least 8 characters"
          required
        />
        <ErrorNote error={save.error} />
        <Button className="min-h-11" disabled={save.isPending}>
          Change password
        </Button>
      </form>
    </Card>
  );
}
