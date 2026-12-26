import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgePercent,
  Building2,
  CalendarDays,
  ChartColumn,
  Clapperboard,
  Film,
  LogIn,
  LogOut,
  type LucideIcon,
  ScanLine,
  ShieldCheck,
  Star,
  Store,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { lazy, Suspense, useEffect, useLayoutEffect } from "react";
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from "react-router";
import { type AccountKind, post, queries, type Session } from "./api";
import { CityButton } from "./city";
import { cn } from "./cn";
import { Button } from "./components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./components/dropdown-menu";
import { Footer } from "./components/footer";
import { SearchBox } from "./components/search-box";
import { AccountPage } from "./pages/AccountPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { MoviePage } from "./pages/MoviePage";
import { MoviesPage } from "./pages/MoviesPage";
import { PaymentPage } from "./pages/PaymentPage";
import { ProfilePage } from "./pages/ProfilePage";
import { SeatsPage } from "./pages/SeatsPage";
import { TicketPage } from "./pages/TicketPage";
import { TicketsPage } from "./pages/TicketsPage";
import { ThemeToggle } from "./theme";
import { Loaded, PageTitle, useAnnounce } from "./ui";

// Customers never need these, so they are only loaded for agencies and admins.
const AdminReportPage = lazy(() => import("./pages/admin/AdminReportPage").then((m) => ({ default: m.AdminReportPage })));
const DiscountsPage = lazy(() => import("./pages/admin/DiscountsPage").then((m) => ({ default: m.DiscountsPage })));
const ReviewsPage = lazy(() => import("./pages/admin/ReviewsPage").then((m) => ({ default: m.ReviewsPage })));
const UsersPage = lazy(() => import("./pages/admin/AccountsPages").then((m) => ({ default: m.UsersPage })));
const AgenciesPage = lazy(() => import("./pages/admin/AccountsPages").then((m) => ({ default: m.AgenciesPage })));
const CheckInPage = lazy(() => import("./pages/manage/CheckInPage").then((m) => ({ default: m.CheckInPage })));
const ManageMoviesPage = lazy(() => import("./pages/manage/ManageMoviesPage").then((m) => ({ default: m.ManageMoviesPage })));
const ManageShowsPage = lazy(() => import("./pages/manage/ManageShowsPage").then((m) => ({ default: m.ManageShowsPage })));
const ManageTheatersPage = lazy(() =>
  import("./pages/manage/ManageTheatersPage").then((m) => ({ default: m.ManageTheatersPage })),
);
const DashboardPage = lazy(() => import("./pages/manage/DashboardPage").then((m) => ({ default: m.DashboardPage })));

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
          <Route path="profile" element={<ProfilePage kind="user" />} />
        </Route>
        <Route path="manage" element={<Require kind="agency" />}>
          <Route index element={<DashboardPage />} />
          <Route path="shows" element={<ManageShowsPage />} />
          <Route path="theaters" element={<ManageTheatersPage />} />
          <Route path="movies" element={<ManageMoviesPage />} />
          <Route path="check-in" element={<CheckInPage />} />
          <Route path="profile" element={<ProfilePage kind="agency" />} />
        </Route>
        <Route path="admin" element={<Require kind="admin" />}>
          <Route index element={<AdminReportPage />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="agencies" element={<AgenciesPage />} />
          <Route path="discounts" element={<DiscountsPage />} />
          <Route path="reviews" element={<ReviewsPage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function Require({ kind }: { kind: AccountKind }) {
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
            to={`/login?${kind === "user" ? "" : `as=${kind}&`}next=${encodeURIComponent(pathname + search)}`}
          />
        )
      }
    </Loaded>
  );
}

function NotFound() {
  return (
    <div className="container mx-auto flex flex-col items-center gap-5 px-4 py-20 text-center">
      <Film className="size-14 text-muted-foreground" aria-hidden="true" />
      <PageTitle title="Page not found">There is nothing at this address</PageTitle>
      <Button className="min-h-11" asChild>
        <Link to="/">See movies</Link>
      </Button>
    </div>
  );
}

const TOP_LINK =
  "hidden items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none md:flex aria-[current=page]:bg-muted aria-[current=page]:text-foreground";
const BOTTOM_LINK =
  "flex flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-link focus-visible:outline-none focus-visible:ring-inset aria-[current=page]:text-link";

type Destination = { to: string; icon: LucideIcon; label: string; end?: boolean };
const AGENCY: Destination[] = [
  { to: "/manage", icon: ChartColumn, label: "Dashboard", end: true },
  { to: "/manage/shows", icon: CalendarDays, label: "Shows" },
  { to: "/manage/movies", icon: Film, label: "Movies" },
  { to: "/manage/theaters", icon: Store, label: "Theaters" },
  { to: "/manage/check-in", icon: ScanLine, label: "Check in" },
];
const ADMIN: Destination[] = [
  { to: "/admin", icon: ChartColumn, label: "Report", end: true },
  { to: "/admin/users", icon: Users, label: "Users" },
  { to: "/admin/agencies", icon: Building2, label: "Agencies" },
  { to: "/admin/discounts", icon: BadgePercent, label: "Discounts" },
  { to: "/admin/reviews", icon: Star, label: "Reviews" },
];
const CUSTOMER: Destination[] = [
  { to: "/", icon: Clapperboard, label: "Movies", end: true },
  { to: "/tickets", icon: Ticket, label: "My tickets" },
];

function Layout() {
  const { pathname, search } = useLocation();
  const { data: session } = useQuery(queries.session());
  const managing = /^\/(manage|admin)(\/|$)/.test(pathname);
  const agencyLook = managing || new URLSearchParams(search).has("as");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("agency", agencyLook);
  }, [agencyLook]);

  const signedOut = session && !session.user && !session.agency && !session.admin;
  // Choosing seats and paying has its own bar at the bottom, and no distractions.
  const inCheckout = /^\/(shows|pay)\//.test(pathname);
  const destinations = session?.admin ? ADMIN : session?.agency ? AGENCY : CUSTOMER;

  return (
    <>
      <a
        href="#main"
        className="sr-only z-60 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      {managing && session?.admin ? (
        <Sidebar icon={ShieldCheck} name="Admin" destinations={ADMIN} />
      ) : managing && session?.agency ? (
        <Sidebar icon={Building2} name={session.agency.name} destinations={AGENCY} />
      ) : (
        <Header session={session} />
      )}
      <main id="main" className={cn("min-h-[70vh] outline-none", managing && "px-4 py-6 md:p-8 lg:ml-64")} tabIndex={-1}>
        <Suspense fallback={<p role="status">Loading</p>}>
          <Outlet />
        </Suspense>
      </main>
      {managing || inCheckout ? <div className="h-(--tabs-height)" /> : <Footer />}
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-40 flex h-(--tabs-height) border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {[...destinations, ...(signedOut ? [{ to: "/login", icon: LogIn, label: "Log in" }] : [])].map(
          ({ to, icon: Icon, label, end }: Destination) => (
            <NavLink key={to} to={to} end={end} className={BOTTOM_LINK}>
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </NavLink>
          ),
        )}
      </nav>
    </>
  );
}

function Header({ session }: { session: Session | undefined }) {
  const person = session?.admin ?? session?.agency ?? session?.user;
  return (
    <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur print:hidden">
      <div className="container mx-auto flex h-16 items-center gap-2 px-4 md:gap-4">
        <Link to="/" className="flex items-center gap-2 rounded-md text-xl font-bold">
          <Film className="size-8 text-link" aria-hidden="true" />
          CineBook
        </Link>
        <CityButton className="ml-auto px-2 md:ml-0 md:px-4" />
        <SearchBox className="mx-auto hidden max-w-xl md:block" />
        <nav aria-label="Main" className="contents">
          <NavLink to="/" end className={cn(TOP_LINK, "md:hidden lg:flex")}>
            <Clapperboard className="size-4" aria-hidden="true" /> Movies
          </NavLink>
          {session?.admin ? (
            <NavLink to="/admin" className={TOP_LINK}>
              <ShieldCheck className="size-4" aria-hidden="true" /> Admin
            </NavLink>
          ) : session?.agency ? (
            <NavLink to="/manage" className={TOP_LINK}>
              <Building2 className="size-4" aria-hidden="true" /> Manage
            </NavLink>
          ) : (
            <NavLink to="/tickets" className={TOP_LINK}>
              <Ticket className="size-4" aria-hidden="true" />
              <span className="whitespace-nowrap">My tickets</span>
            </NavLink>
          )}
        </nav>
        <div className="flex items-center gap-1 md:gap-2">
          <ThemeToggle />
          {person && <AccountMenu name={person.name} />}
          {session && !person && (
            <>
              <Button variant="ghost" className="hidden md:inline-flex" asChild>
                <Link to="/login">Log in</Link>
              </Button>
              <Button className="hidden md:inline-flex" asChild>
                <Link to="/register">Sign up</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

/** The menu for agencies and admins: a sidebar on computers, a slim bar with tabs below on smaller screens. */
function Sidebar({ icon: Home, name, destinations }: { icon: LucideIcon; name: string; destinations: Destination[] }) {
  return (
    <header className="sticky top-0 z-50 flex items-center gap-3 border-b bg-card px-4 py-3 lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex-col lg:items-stretch lg:gap-0 lg:border-r lg:border-b-0 lg:p-0">
      <Link to={destinations[0]!.to} className="flex min-w-0 flex-1 items-center gap-3 rounded-md lg:flex-none lg:border-b lg:p-6">
        <Home className="size-8 shrink-0 text-link" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block text-lg leading-tight font-bold">CineBook</span>
          <span className="block truncate text-xs text-muted-foreground">{name}</span>
        </span>
      </Link>
      <nav aria-label="Main" className="hidden gap-1 md:flex lg:flex-1 lg:flex-col lg:p-4">
        {destinations.map(({ to, icon: Icon, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className="hover-elevate flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-primary/15 aria-[current=page]:text-link lg:min-h-11"
          >
            <Icon className="size-5" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-1 lg:border-t lg:p-4">
        <ThemeToggle />
        <AccountMenu name={name} />
      </div>
    </header>
  );
}

function AccountMenu({ name }: { name: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const { data: session } = useQuery(queries.session());
  const profile = session?.user ? "/profile" : session?.agency ? "/manage/profile" : null;
  const logOut = async () => {
    try {
      await post("/logout");
    } catch (problem) {
      announce(`Could not log out. ${(problem as Error).message}`);
      return;
    }
    navigate("/");
    client.clear();
    client.setQueryData(queries.session().queryKey, { user: null, agency: null, admin: null });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Account">
          <User className="size-5!" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel className="px-2 py-1.5 text-sm font-medium break-words">{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {profile && (
          <DropdownMenuItem onSelect={() => navigate(profile)}>
            <User aria-hidden="true" /> Profile
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => navigate("/")}>
          <Clapperboard aria-hidden="true" /> See movies
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={logOut}>
          <LogOut aria-hidden="true" /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
