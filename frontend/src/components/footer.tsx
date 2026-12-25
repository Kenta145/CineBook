import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Film } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { queries } from "../api";
import { useCity } from "../city";

const CONTACTS = [
  ["GitHub", "https://github.com/Kenta145"],
  ["LinkedIn", "https://www.linkedin.com/in/kenta145/"],
] as const;

const LINK =
  "rounded-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none";

const Column = ({ title, children }: { title: string; children: ReactNode }) => (
  <div>
    <h2 className="mb-3 text-sm font-semibold">{title}</h2>
    {children}
  </div>
);

export function Footer() {
  const { data: cities } = useQuery(queries.cities());
  const { setCityId } = useCity();
  const navigate = useNavigate();
  const openCity = (id: number) => {
    setCityId(String(id));
    navigate("/");
    window.scrollTo(0, 0);
  };
  return (
    <footer className="print:hidden border-t bg-card pb-(--tabs-height) text-sm">
      <div className="container mx-auto grid gap-8 px-4 py-10 md:grid-cols-[1.5fr_1fr_1.5fr_1fr]">
        <div>
          <p className="flex items-center gap-2 text-lg font-bold">
            <Film className="size-6 text-link" aria-hidden="true" /> CineBook
          </p>
          <p className="mt-2 max-w-xs text-muted-foreground">Find a movie, choose your seats and get your ticket in minutes.</p>
        </div>
        <Column title="Explore">
          <ul className="space-y-2">
            <li><Link className={LINK} to="/">Movies</Link></li>
            <li><Link className={LINK} to="/?view=soon">Coming soon</Link></li>
            <li><Link className={LINK} to="/tickets">My tickets</Link></li>
            <li><Link className={LINK} to="/register?as=agency">List your theater</Link></li>
          </ul>
        </Column>
        <Column title="Cities">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2">
            {cities?.map((city) => (
              <li key={city.city_id}>
                <button className={LINK} onClick={() => openCity(city.city_id)}>{city.name}</button>
              </li>
            ))}
          </ul>
        </Column>
        <Column title="Contact">
          <ul className="space-y-2">
            {CONTACTS.map(([name, address]) => (
              <li key={name}>
                <a className={`${LINK} inline-flex items-center gap-1.5`} href={address}>
                  {name} <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </Column>
      </div>
      <p className="container mx-auto border-t px-4 py-4 text-muted-foreground">
        © {new Date().getFullYear()} CineBook. Payments on this site are simulated, so no money is charged.
      </p>
    </footer>
  );
}
