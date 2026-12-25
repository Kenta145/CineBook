import { useQuery } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useState } from "react";
import { queries } from "./api";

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
