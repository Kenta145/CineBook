import { X } from "lucide-react";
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
import type { UseQueryResult } from "@tanstack/react-query";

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
    <h1 ref={heading} tabIndex={-1} className={className}>
      {children}
    </h1>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="note note-error" role="alert">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

/** Shows a loading or error state until the data is there. */
export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.error) {
    return (
      <div className="stack">
        <ErrorNote error={query.error} />
        <button className="button button-quiet" onClick={() => query.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return (
    <p className="loading" role="status">
      Loading
    </p>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string };

export function Field({ label, hint, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && (
        <small id={`${id}-hint`} className="muted">
          {hint}
        </small>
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
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} required disabled={disabled} {...chosen}>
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
    >
      <div className="dialog-body stack">
        <div className="row">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

type ConfirmProps = {
  label: string; // on the button that opens the question
  about: string; // what it acts on, for screen readers
  question: string;
  explanation: string;
  action: string;
  done: string;
  run: () => Promise<unknown>;
};

/** A button for something that cannot be undone: asks first, then reports back. */
export function ConfirmButton({ label, about, question, explanation, action, done, run }: ConfirmProps) {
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
      <button className="button button-small button-danger" aria-label={`${label} ${about}`} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <Dialog title={question} onClose={() => setOpen(false)}>
          <p>{explanation}</p>
          <ErrorNote error={error} />
          <div className="button-row">
            <button className="button button-quiet" onClick={() => setOpen(false)}>
              Keep it
            </button>
            <button className="button button-danger" disabled={busy} onClick={confirm}>
              {action}
            </button>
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
      <div className="announcement" role="status">
        {message && <p>{message}</p>}
      </div>
    </Announce.Provider>
  );
}

/** Text values of a submitted form. */
export const formValues = (form: HTMLFormElement) =>
  Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, String(value)]));
