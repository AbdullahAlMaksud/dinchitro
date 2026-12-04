"use client";
import {
  MapContainer,
  Pane,
  GeoJSON,
  CircleMarker,
  Tooltip,
  useMap,
} from "react-leaflet";
import { useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { heatBounds, noWeatherColor, renderWeatherField, weatherColor } from "../lib/weather-heat";
import type { Path } from "leaflet";
import MapHeadline, { type HeadlineProps } from "./map-headline";
import {
  colors,
  districtColor,
  bn, unit,
  type Boundaries,
  type Log,
  type Metric,
  type Mode,
} from "../lib/atlas";
type Props = {
  geo: Boundaries;
  log: Log | null;
  mode: Mode;
  metric: Metric;
  choose: (type: "district" | "event" | "weather", id: string) => void;
  headlines?: HeadlineProps & { selection: string };
};
function MapResize() {
  const map = useMap();
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  return null;
}
function WeatherPattern({ id, image }: { id: string; image: string }) {
  const map = useMap();
  const ref = useRef<SVGPatternElement>(null);
  useLayoutEffect(() => {
    const align = () => {
      const pattern = ref.current;
      if (!pattern) return;
      const { west, north, east, south } = heatBounds;
      const nw = map.latLngToLayerPoint([north, west]);
      const se = map.latLngToLayerPoint([south, east]);
      pattern.setAttribute("x", String(nw.x));
      pattern.setAttribute("y", String(nw.y));
      pattern.setAttribute("width", String(se.x - nw.x));
      pattern.setAttribute("height", String(se.y - nw.y));
    };
    align();
    map.on("zoom viewreset moveend resize", align);
    return () => { map.off("zoom viewreset moveend resize", align); };
  }, [map]);
  return <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
    <defs><pattern ref={ref} id={id} patternUnits="userSpaceOnUse" viewBox="0 0 1 1" preserveAspectRatio="none">
      <image href={image} width="1" height="1" preserveAspectRatio="none" />
    </pattern></defs>
  </svg>;
}
export default function AtlasMap({ geo, log, mode, metric, choose, headlines }: Props) {
  const events = log?.events ?? [];
  const heatId = "weather-field-" + useId().replace(/[^a-z0-9_-]/gi, "");
  const readings = log?.weather;
  const heatImage = useMemo(() => mode === "weather" && readings
    ? renderWeatherField(readings, metric)?.toDataURL() : null, [mode, metric, readings]);
  return (
    <MapContainer
      bounds={[
        [20.6, 88],
        [26.65, 92.7],
      ]}
      boundsOptions={{ padding: [6, 6] }}
      zoomSnap={0.1}
      zoomDelta={0.5}
      minZoom={5}
      maxZoom={11}
      scrollWheelZoom={false}
      attributionControl={false}
      className="atlas-map"
    >
      <MapResize />
      {heatImage && <WeatherPattern id={heatId} image={heatImage} />}
      {headlines && <MapHeadline key={headlines.selection} {...headlines} geo={geo} />}
      <Pane name="district-boundaries" style={{ zIndex: 390 }}>
        <GeoJSON
          pane="district-boundaries"
          key={[log?.updated, log?.day, mode, metric].join("/")}
          data={geo}
          style={(f) => ({
            color: "#fff",
            weight: 1,
            fillOpacity: 1,
            fillColor:
              mode === "news"
                ? districtColor(
                    events.filter((e) => e.district === f?.properties.id),
                  )
                : heatImage ? `url(#${heatId})` : noWeatherColor,
          })}
          onEachFeature={(feature, layer) => {
            const p = feature.properties;
            const text = document.createElement("span");
            const story =
              mode === "news" && events.find((e) => e.district === p.id);
            if (story) {
              const flag = document.createElement("i");
              flag.className = "bd-flag";
              flag.setAttribute("aria-hidden", "true");
              text.className = "map-story-tip";
              text.append(
                flag,
                document.createTextNode((p.bn || p.name) + " · " + story.title),
              );
            } else {
              text.textContent = p.bn || p.name;
            }
            layer.bindTooltip(text, { sticky: true });
            layer.on({
              click: () =>
                mode === "weather"
                  ? choose("weather", p.division.toLowerCase())
                  : choose("district", p.id),
              mouseover: () => {
                (layer as Path).bringToFront();
                (layer as Path).setStyle({ weight: 2, color: "#484842" });
              },
              mouseout: () => {
                (layer as Path).setStyle({ weight: 1, color: "#fff" });
              },
            });
          }}
        />
      </Pane>
      {mode === "news"
        ? events
            .filter((e) => e.point)
            .map((e) => (
              <CircleMarker
                key={e.id}
                center={e.point!}
                radius={8}
                pathOptions={{
                  color: "white",
                  weight: 3,
                  fillColor: colors[e.impact],
                  fillOpacity: 1,
                }}
                eventHandlers={{ click: () => choose("event", e.id) }}
              >
                <Tooltip>
                  <span className="map-story-tip">
                    <i className="bd-flag" aria-hidden="true" />
                    {e.title}
                  </span>
                </Tooltip>
              </CircleMarker>
            ))
        : log?.weather.map((w) => (
            <CircleMarker
              key={w.id}
              center={[w.lat, w.lon]}
              radius={5}
              pathOptions={{
                color: "white",
                weight: 2,
                fillColor: weatherColor(w[metric], metric),
                fillOpacity: 0.95,
              }}
              eventHandlers={{ click: () => choose("weather", w.id) }}
            >
              <Tooltip>{w.name} · {w[metric] === null ? "তথ্য নেই" : bn(w[metric]!) + unit(metric)}</Tooltip>
            </CircleMarker>
          ))}
    </MapContainer>
  );
}
