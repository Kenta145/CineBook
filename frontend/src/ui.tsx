import type { UseQueryResult } from "@tanstack/react-query";
import { CircleAlert, Eye, EyeOff, X } from "lucide-react";
import {
  createContext,
  type InputHTMLAttributes,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "./cn";
import { Button } from "./components/button";
import { Input } from "./components/input";
import { Skeleton } from "./components/skeleton";

let pagesOpened = 0;

/** The page heading. After moving to a new page it takes focus, so screen
 *  readers announce the page and the keyboard continues from its top. */
export function PageTitle({ children, title, className }: { children: ReactNode; title: string; className?: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pagesOpened++ > 0) heading.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    document.title = `${title} | CineBook`;
  }, [title]);
  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className={cn("text-2xl font-bold tracking-tight text-balance outline-none md:text-3xl", className)}
    >
      {children}
    </h1>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md bg-alarm-soft px-4 py-3 text-sm font-medium text-alarm">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

type LoadedProps<T> = {
  query: UseQueryResult<T>;
  children: (data: T) => ReactNode;
  page?: boolean; // when it stands for the whole page, so it needs its own margins
};

/** Shows a loading or error state until the data is there. */
export function Loaded<T>({ query, children, page }: LoadedProps<T>) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  const frame = page ? "container mx-auto max-w-5xl space-y-4 px-4 py-8" : "space-y-4";
  if (query.error) {
    return (
      <div className={frame}>
        {page && <PageTitle title="Not available">This page is not available</PageTitle>}
        <ErrorNote error={query.error} />
        <Button variant="outline" className="min-h-10" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading" className={frame}>
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
    </div>
  );
}

const CONTROL =
  "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 md:h-10 md:text-sm";
export const selectStyle = CONTROL;

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, type, className, ...input }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={cn("h-11 md:h-10", isPassword && "pr-12")}
          {...input}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={shown ? "Hide password" : "Show password"}
            onClick={() => setShown(!shown)}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none"
          >
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

type SelectProps = {
  label: string;
  name: string;
  options: { value: number; label: string }[];
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
};

export function Select({ label, name, options, value, onChange, disabled }: SelectProps) {
  const id = useId();
  const chosen = onChange
    ? { value, onChange: (event: { target: { value: string } }) => onChange(event.target.value) }
    : { defaultValue: "" };
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select id={id} name={name} required disabled={disabled} className={CONTROL} {...chosen}>
        <option value="">Choose</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current!;
    if (!element.open) element.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && onClose()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg rounded-lg border bg-card text-card-foreground backdrop:bg-black/80"
    >
      <div className="space-y-4 p-5 md:p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl font-semibold">
            {title}
          </h2>
          <Button variant="ghost" size="icon" className="-mr-2 size-11" aria-label="Close" onClick={onClose}>
            <X className="size-5!" />
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

type ConfirmProps = {
  label: ReactNode; // on the button that opens the question
  name: string; // the same in words, with what it acts on, for screen readers
  question: string;
  explanation: string;
  action: string;
  keep?: string; // the way out
  done: string;
  run: () => Promise<unknown>;
};

/** A button for something that cannot be undone: asks first, then reports back. */
export function ConfirmButton({ label, name, question, explanation, action, keep = "Keep it", done, run }: ConfirmProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const announce = useAnnounce();
  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await run();
      setOpen(false);
      announce(done);
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button variant="outline" className="min-h-10 min-w-10 border-alarm/50! px-3 text-alarm" aria-label={name} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open && (
        <Dialog title={question} onClose={() => setOpen(false)}>
          <p className="text-muted-foreground">{explanation}</p>
          <ErrorNote error={error} />
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <Button variant="outline" className="min-h-10" onClick={() => setOpen(false)}>
              {keep}
            </Button>
            <Button className="min-h-10 border-red-800 bg-red-700 text-white" disabled={busy} onClick={confirm}>
              {action}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

const Announce = createContext<(message: string) => void>(() => {});
export const useAnnounce = () => useContext(Announce);

/** Short confirmations at the edge of the screen, also read out loud. */
export function Announcements({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  return (
    <Announce.Provider value={setMessage}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--tabs-height))] z-50 flex justify-center">
        {message && <p className="rounded-md bg-foreground px-5 py-3 text-sm font-medium text-background shadow-lg">{message}</p>}
      </div>
    </Announce.Provider>
  );
}

/** Text values of a submitted form. */
export const formValues = (form: HTMLFormElement) =>
  Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, String(value)]));
