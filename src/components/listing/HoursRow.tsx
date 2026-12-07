import { formatHours, isOpenAt, nextOpenLabel, type WeekHours } from "../../lib/hours";

interface Props {
  hours: WeekHours;
}

export function HoursRow({ hours }: Props) {
  const open = isOpenAt(hours, new Date());
  const summary = formatHours(hours);
  if (!summary) return <p className="hours">Hours not listed</p>;
  return (
    <div className="hours">
      <p>{summary}</p>
      <p className="hours-status">
        {open === null ? "Hours not listed" : open ? "Open now" : nextOpenLabel(hours, new Date())}
      </p>
    </div>
  );
}
