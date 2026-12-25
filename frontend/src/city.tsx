import { useQuery } from "@tanstack/react-query";
import { Check, Globe, MapPin } from "lucide-react";
import { createContext, type ReactNode, useContext, useState } from "react";
import { queries } from "./api";
import { cn } from "./cn";
import { Button } from "./components/button";
import { Skeleton } from "./components/skeleton";
import { Dialog, Loaded } from "./ui";

const KEY = "selectedCityId";
const City = createContext({ cityId: "", setCityId: (_: string) => {} });
export const useCity = () => useContext(City);

export function CityProvider({ children }: { children: ReactNode }) {
  const [cityId, setCityId] = useState(() => localStorage.getItem(KEY) ?? "");
  const choose = (id: string) => {
    localStorage.setItem(KEY, id);
    setCityId(id);
  };
  return <City.Provider value={{ cityId, setCityId: choose }}>{children}</City.Provider>;
}

/** The chosen city's name, or "all cities". */
export function useCityName() {
  const { cityId } = useCity();
  const { data } = useQuery(queries.cities());
  return data?.find((city) => String(city.city_id) === cityId)?.name ?? "all cities";
}

export function CityButton({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const name = useCityName();
  const label = name === "all cities" ? "All cities" : name;
  return (
    <>
      <Button variant="ghost" className={className} aria-label={`City: ${label}`} onClick={() => setOpen(true)}>
        <MapPin />
        <span className="max-w-28 truncate">{label}</span>
      </Button>
      {open && (
        <Dialog title="Select your city" onClose={() => setOpen(false)}>
          <CityGrid onChosen={() => setOpen(false)} />
        </Dialog>
      )}
    </>
  );
}

function CityGrid({ onChosen }: { onChosen: () => void }) {
  const { cityId, setCityId } = useCity();
  const cities = useQuery(queries.cities());
  const option = (id: string, name: string, Icon = MapPin) => {
    const chosen = id === cityId;
    return (
      <button
        key={id}
        aria-pressed={chosen}
        onClick={() => {
          setCityId(id);
          onChosen();
        }}
        className={cn(
          "hover-elevate relative flex flex-col items-center gap-1 rounded-md border p-4 text-sm font-medium transition-colors",
          "focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none",
          chosen ? "border-link bg-primary/10" : "hover:border-link/50",
        )}
      >
        <Icon className={cn("size-5", chosen ? "text-link" : "text-muted-foreground")} aria-hidden="true" />
        {name}
        {chosen && <Check className="absolute top-2 right-2 size-4 text-link" aria-hidden="true" />}
      </button>
    );
  };
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {option("", "All cities", Globe)}
      {cities.isPending && Array.from({ length: 8 }, (_, index) => <Skeleton key={index} className="h-20" />)}
      {!cities.isPending && (
        <Loaded query={cities}>{(all) => all.map((city) => option(String(city.city_id), city.name))}</Loaded>
      )}
    </div>
  );
}

/** A small inline choice, used inside headings. */
export function CitySelect() {
  const { cityId, setCityId } = useCity();
  const cities = useQuery(queries.cities());
  return (
    <select className="city-select" aria-label="City" value={cityId} onChange={(event) => setCityId(event.target.value)}>
      <option value="">all cities</option>
      {cities.data?.map((city) => (
        <option key={city.city_id} value={city.city_id}>
          {city.name}
        </option>
      ))}
    </select>
  );
}
