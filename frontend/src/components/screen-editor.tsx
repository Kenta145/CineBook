import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { FORMATS, put, type Screen, type SeatType } from "../api";
import { cn } from "../cn";
import { countTypes, SEAT_TYPES, seatRows, TYPE_ORDER } from "../seats";
import { Dialog, ErrorNote, selectStyle, useAnnounce } from "../ui";
import { Button } from "./button";

type ScreenEditorProps = { url: string; screen: Screen; where: string };

/** Opens the editor for what a screen can show and the seat type of each row. */
export function EditScreenButton({ url, screen, where }: ScreenEditorProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        className="min-h-10 px-3"
        aria-label={`Edit screen ${screen.screen_number} at ${where}`}
        onClick={() => setOpen(true)}
      >
        <Pencil aria-hidden="true" /> <span className="hidden sm:inline">Edit</span>
      </Button>
      {open && <EditScreenDialog url={url} screen={screen} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditScreenDialog({ url, screen, onClose }: { url: string; screen: Screen; onClose: () => void }) {
  const client = useQueryClient();
  const announce = useAnnounce();
  const rows = seatRows(screen.capacity);
  const [types, setTypes] = useState<SeatType[]>(screen.rows);
  const [formats, setFormats] = useState(screen.formats);
  const [from, setFrom] = useState(rows.length - 1);
  const [to, setTo] = useState(rows.length - 1);
  const [type, setType] = useState<SeatType>("premium");

  const save = useMutation({
    // Both can be saved again safely, so trying again after an error is fine.
    mutationFn: async () => {
      await put(`${url}/formats`, { formats });
      await put(`${url}/rows`, { rows: types });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["agency"] });
      announce("Screen saved");
      onClose();
    },
  });
  const apply = () => {
    const [first, last] = from <= to ? [from, to] : [to, from];
    setTypes(types.map((current, index) => (index >= first && index <= last ? type : current)));
  };
  const rowSelect = (label: string, value: number, onChange: (row: number) => void) => (
    <label className="space-y-1.5 text-sm font-medium">
      <span className="block">{label}</span>
      <select className={selectStyle} value={value} onChange={(event) => onChange(Number(event.target.value))}>
        {rows.map((row, index) => (
          <option key={row.name} value={index}>
            {row.name}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Dialog title={`Edit screen ${screen.screen_number}`} onClose={onClose}>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Formats it can show</legend>
        <div className="flex flex-wrap gap-2">
          {FORMATS.map((format) => (
            <label
              key={format}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-sm has-focus-visible:ring-2 has-focus-visible:ring-link md:min-h-10"
            >
              <input
                type="checkbox"
                className="size-4 accent-primary outline-none"
                checked={formats.includes(format)}
                onChange={(event) =>
                  setFormats(event.target.checked ? [...formats, format] : formats.filter((name) => name !== format))
                }
              />
              {format}
            </label>
          ))}
        </div>
      </fieldset>
      <h3 className="border-t pt-4 font-medium">Seat types</h3>
      <p className="text-sm text-muted-foreground">
        Row A is closest to the screen. Tickets already sold do not change. Upcoming shows without a price for a type
        charge their regular price.
      </p>
      <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_1.6fr_auto]">
        {rowSelect("From row", from, setFrom)}
        {rowSelect("To row", to, setTo)}
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Type</span>
          <select className={selectStyle} value={type} onChange={(event) => setType(event.target.value as SeatType)}>
            {TYPE_ORDER.map((name) => (
              <option key={name} value={name}>
                {SEAT_TYPES[name].name}
              </option>
            ))}
          </select>
        </label>
        <Button variant="outline" className="min-h-11 md:min-h-10" onClick={apply}>
          Apply
        </Button>
      </div>
      <ol aria-label="Rows" tabIndex={0} className="max-h-72 space-y-1.5 overflow-y-auto rounded-md border p-3">
        {rows.map((row, index) => {
          const { name, colour } = SEAT_TYPES[types[index]!];
          return (
            <li key={row.name} className="grid grid-cols-[1.75rem_1fr_4.5rem] items-center gap-2 text-sm">
              <span className="font-medium">{row.name}</span>
              <span aria-hidden="true" className="grid grid-cols-10 gap-1">
                {row.seats.map((seat) => (
                  <i key={seat} className={cn("aspect-square max-h-5 rounded-t-sm", colour)} />
                ))}
              </span>
              <span className="text-right">{name}</span>
            </li>
          );
        })}
      </ol>
      <p role="status" className="text-sm">
        {countTypes(screen.capacity, types)}
      </p>
      <ErrorNote error={save.error} />
      <Button size="lg" className="min-h-11 w-full" disabled={save.isPending} onClick={() => save.mutate()}>
        Save screen
      </Button>
    </Dialog>
  );
}
