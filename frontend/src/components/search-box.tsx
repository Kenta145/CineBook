import { Search } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { cn } from "../cn";

/** Filters the home page while typing. From any other page, it goes there first. */
export function SearchBox({ className }: { className?: string }) {
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const home = pathname === "/";
  const search = (text: string) => {
    const next = new URLSearchParams(home ? params : undefined);
    if (text) next.set("q", text);
    else next.delete("q");
    navigate({ pathname: "/", search: next.toString() }, { replace: home });
  };
  return (
    <search className={cn("relative w-full", className)}>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        type="search"
        aria-label="Search movies"
        placeholder="Search by title, genre or language"
        value={home ? (params.get("q") ?? "") : ""}
        onChange={(event) => search(event.target.value)}
        className="h-11 w-full rounded-md bg-muted pr-4 pl-10 text-base outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-link md:h-9 md:text-sm"
      />
    </search>
  );
}
