"use client";
import { useEffect, useRef } from "react";
import {
  DayPicker,
  type DayButtonProps,
  type RootProps,
} from "react-day-picker";
import { bn as bengali } from "date-fns/locale/bn";
import { format } from "date-fns/format";
import { bn, dayTitle, dhakaDay } from "../../lib/atlas";

// Single-date adaptation of shadcn/ui Calendar, styled with the portal's CSS.
function CalendarDayButton({ day, modifiers, ...props }: DayButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modifiers.focused) ref.current?.focus();
  }, [modifiers.focused]);
  return (
    <button
      {...props}
      ref={ref}
      data-date={format(day.date, "yyyy-MM-dd")}
      data-selected-single={modifiers.selected || undefined}
    />
  );
}
function CalendarRoot({ rootRef, ...props }: RootProps) {
  return <div {...props} ref={rootRef} data-slot="calendar" />;
}
export function Calendar({
  day,
  onSelect,
}: {
  day: string;
  onSelect: (day: string) => void;
}) {
  const selected = new Date(day + "T12:00:00");
  const today = new Date(dhakaDay() + "T12:00:00");
  return (
    <DayPicker
      mode="single"
      required
      locale={bengali}
      selected={selected}
      defaultMonth={selected}
      today={today}
      endMonth={today}
      disabled={{ after: today }}
      showOutsideDays
      fixedWeeks
      captionLayout="label"
      formatters={{
        formatDay: (d) => bn(d.getDate()),
        formatCaption: (d) =>
          d.toLocaleDateString("bn-BD", { month: "long", year: "numeric" }),
      }}
      labels={{
        labelPrevious: () => "আগের মাস",
        labelNext: () => "পরের মাস",
        labelDayButton: (d) => dayTitle(format(d, "yyyy-MM-dd")),
      }}
      components={{ Root: CalendarRoot, DayButton: CalendarDayButton }}
      onSelect={(d) => onSelect(format(d, "yyyy-MM-dd"))}
    />
  );
}
