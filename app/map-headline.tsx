import { useEffect, useMemo, useRef, useState } from "react";
import { geoJSON, latLng, type Popup as LeafletPopup } from "leaflet";
import { Popup, useMap } from "react-leaflet";
import { label, colors, type Boundaries, type NewsEvent } from "../lib/atlas";
export type HeadlineProps = {
  events: NewsEvent[];
  articles: { title: string; url: string }[];
  select: (type: "event" | "article", id: string) => void;
};
export default function MapHeadline({
  events,
  articles,
  select,
  geo,
}: HeadlineProps & { geo: Boundaries }) {
  const map = useMap();
  const popup = useRef<LeafletPopup>(null);
  const [index, setIndex] = useState(0);
  const count = events.length || articles.length;
  const position = count ? index % count : 0;
  const event = events[position];
  const article = articles[position];
  const district = geo.features.find((f) => f.properties.id === event?.district);
  const anchor = useMemo(() => {
    if (!event || event.national) return null;
    if (event.point) return latLng(...event.point);
    return district ? geoJSON(district).getBounds().getCenter() : null;
  }, [event, district]);
  useEffect(() => {
    const update = () => popup.current?.update();
    map.on("resize", update);
    return () => { map.off("resize", update); };
  }, [map]);
  if (!count) return null;
  const title = event?.title ?? article.title;
  const card = (
    <div className="map-headline glass-headline" aria-live="polite">
      <div className="glass-meta">
        <span className="bd-flag" aria-label="বাংলাদেশ" role="img" />
        <strong className="headline-type" style={{ color: event ? colors[event.impact] : undefined }}>
          {event ? label[event.impact] : "মূল প্রতিবেদন"}
        </strong>
        <span className="headline-place">
          {event?.national ? "জাতীয়" : district ? district.properties.bn + (event?.point ? "" : " জেলা") : ""}
        </span>
      </div>
      <button
        className="headline-title"
        title={title}
        onClick={() =>
          select(event ? "event" : "article", event?.id ?? article.url)
        }
      >
        {title}
      </button>
      {count > 1 && (
        <button className="headline-next" aria-label="পরের খবর" onClick={() => setIndex((i) => i + 1)}>
          ›
        </button>
      )}
    </div>
  );
  if (!anchor) return <div className="map-selection unlocated-headline">{card}</div>;
  return (
    <Popup key={event.id} ref={popup} position={anchor} className="story-pin"
      minWidth={160} maxWidth={280} closeButton={false} closeOnClick={false}
      closeOnEscapeKey={false} autoPanPadding={[12, 12]} offset={[0, -3]}>
      {card}
    </Popup>
  );
}
