import "@fontsource-variable/anybody/standard.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./styles.css";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { ApiError, queries } from "./api";
import { App } from "./App";
import { CityProvider } from "./city";
import { Announcements } from "./ui";

// When the server says a login has ended, stop showing the person as logged in.
const onError = (error: unknown) => {
  if (error instanceof ApiError && error.status === 401) {
    client.invalidateQueries({ queryKey: queries.session().queryKey });
  }
};

const client: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status in { 400: 1, 401: 1, 404: 1 }),
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <CityProvider>
          <Announcements>
            <App />
          </Announcements>
        </CityProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
