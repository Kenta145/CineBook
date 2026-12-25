import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChartColumn, Clapperboard, Film, LogIn, LogOut, type LucideIcon, ScanLine, Store, Ticket } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import { post, queries } from "./api";
import { AccountPage } from "./pages/AccountPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { MoviePage } from "./pages/MoviePage";
import { MoviesPage } from "./pages/MoviesPage";
import { PaymentPage } from "./pages/PaymentPage";
import { SeatsPage } from "./pages/SeatsPage";
import { TicketPage } from "./pages/TicketPage";
import { TicketsPage } from "./pages/TicketsPage";
import { CheckInPage } from "./pages/manage/CheckInPage";
import { ManageMoviesPage } from "./pages/manage/ManageMoviesPage";
import { ManageShowsPage } from "./pages/manage/ManageShowsPage";
import { ManageTheatersPage } from "./pages/manage/ManageTheatersPage";
import { SalesPage } from "./pages/manage/SalesPage";
import { ErrorNote, Loaded, PageTitle } from "./ui";

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MoviesPage />} />
        <Route path="movies/:movieId" element={<MoviePage />} />
        <Route path="shows/:showId" element={<SeatsPage />} />
        <Route path="login" element={<AccountPage key="login" mode="login" />} />
        <Route path="register" element={<AccountPage key="register" mode="register" />} />
        <Route element={<Require kind="user" />}>
          <Route path="shows/:showId/checkout" element={<CheckoutPage />} />
          <Route path="pay/:reference" element={<PaymentPage />} />
          <Route path="tickets" element={<TicketsPage />} />
          <Route path="tickets/:reference" element={<TicketPage />} />
        </Route>
        <Route path="manage" element={<Require kind="agency" />}>
          <Route index element={<Navigate to="shows" replace />} />
          <Route path="shows" element={<ManageShowsPage />} />
          <Route path="theaters" element={<ManageTheatersPage />} />
          <Route path="movies" element={<ManageMoviesPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="check-in" element={<CheckInPage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function Require({ kind }: { kind: "user" | "agency" }) {
  const session = useQuery(queries.session());
  const { pathname, search } = useLocation();
  return (
    <Loaded query={session}>
      {(data) =>
        data[kind] ? (
          <Outlet />
        ) : (
          <Navigate
            replace
            to={`/login?${kind === "agency" ? "as=agency&" : ""}next=${encodeURIComponent(pathname + search)}`}
          />
        )
      }
    </Loaded>
  );
}

function NotFound() {
  return (
    <div className="stack">
      <PageTitle title="Page not found">There is nothing at this address</PageTitle>
      <Link className="button" to="/">
        See movies
      </Link>
    </div>
  );
}

function Tab({ to, icon: Icon, children, end }: { to: string; icon: LucideIcon; children: ReactNode; end?: boolean }) {
  return (
    <NavLink className="tab" to={to} end={end}>
      <Icon aria-hidden="true" />
      <span>{children}</span>
    </NavLink>
  );
}

function Layout() {
  const { pathname } = useLocation();
  const { data } = useQuery(queries.session());
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const person = data?.agency ?? data?.user;

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="page topbar-inner">
          <Link className="brand" to={data?.agency ? "/manage/shows" : "/"}>
            CineBook
          </Link>
          <nav className="tabs" aria-label="Main">
            {data?.agency ? (
              <>
                <Tab to="/manage/shows" icon={CalendarDays}>Shows</Tab>
                <Tab to="/manage/theaters" icon={Store}>Theaters</Tab>
                <Tab to="/manage/movies" icon={Film}>Movies</Tab>
                <Tab to="/manage/sales" icon={ChartColumn}>Sales</Tab>
                <Tab to="/manage/check-in" icon={ScanLine}>Check in</Tab>
              </>
            ) : (
              <>
                <Tab to="/" end icon={Clapperboard}>Movies</Tab>
                <Tab to="/tickets" icon={Ticket}>My tickets</Tab>
                {data && !data.user && <Tab to="/login" icon={LogIn}>Log in</Tab>}
              </>
            )}
          </nav>
          {person && <LogOutButton name={person.name} />}
        </div>
      </header>
      <main id="main" className="page" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}

function LogOutButton({ name }: { name: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);
  const logOut = async () => {
    try {
      await post("/logout");
    } catch (problem) {
      setError(problem);
      return;
    }
    navigate("/");
    client.clear();
    client.setQueryData(queries.session().queryKey, { user: null, agency: null });
  };
  return (
    <div className="account">
      <span className="account-name">{name}</span>
      <button className="button button-small button-on-dark" onClick={logOut}>
        <LogOut aria-hidden="true" size={16} /> Log out
      </button>
      <ErrorNote error={error} />
    </div>
  );
}
