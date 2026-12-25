import { Calendar, ChevronLeft, Clapperboard, Clock, MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ShowDetails } from "../api";
import { longDate, time, version } from "../format";
import { PageTitle } from "../ui";
import { Button } from "./button";
import { Fact } from "./facts";

/** The bar at the top of each booking step: a way back, and which show this is. */
export function ShowHeader({ show, title, back, children }: { show: ShowDetails; title: string; back: string; children: ReactNode }) {
  return (
    <div className="border-b">
      <div className="container mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
        <Button variant="ghost" size="icon" className="size-11 shrink-0" asChild>
          <Link to={back} aria-label="Back">
            <ChevronLeft className="size-5!" />
          </Link>
        </Button>
        <div className="min-w-0 space-y-1">
          <PageTitle title={title} className="text-xl md:text-2xl">{children}</PageTitle>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <Fact icon={MapPin}>{show.theater_name}, screen {show.screen_number}</Fact>
            <Fact icon={Calendar}>{longDate(show.start_time)}</Fact>
            <Fact icon={Clock}>{time(show.start_time)}</Fact>
            <Fact icon={Clapperboard}>{version(show)}</Fact>
          </p>
        </div>
      </div>
    </div>
  );
}
