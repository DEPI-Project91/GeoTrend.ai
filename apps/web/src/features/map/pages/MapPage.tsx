import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "../leafletIcons";
import { FormBanner } from "@/components/feedback/FormBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatEgp, formatInteger } from "@/features/prediction/format";
import { getModelOptions, getPlaces, getSegments } from "@/features/prediction/service";
import type { ModelOptions, PlacePoint, SegmentRow } from "@/features/prediction/types";

interface RegionStat {
  region: string;
  value: number;
  listings: number;
}

interface MapMarker {
  key: string;
  name: string;
  kind: "region" | "city";
  lat: number;
  lng: number;
  region: string;
  city?: string;
  value: number;
  listings: number;
}

function weightedMedian(segments: SegmentRow[]): number | null {
  if (segments.length === 0) return null;
  const sorted = [...segments].sort((a, b) => a.median_ppsqm - b.median_ppsqm);
  const totalWeight = sorted.reduce((sum, segment) => sum + segment.listings, 0);
  if (totalWeight <= 0) return sorted[0].median_ppsqm;
  let cumulative = 0;
  for (const segment of sorted) {
    cumulative += segment.listings;
    if (cumulative >= totalWeight / 2) return segment.median_ppsqm;
  }
  return sorted[sorted.length - 1].median_ppsqm;
}

function regionStatsFrom(segments: SegmentRow[]): RegionStat[] {
  const byRegion = new Map<string, SegmentRow[]>();
  for (const segment of segments) {
    const rows = byRegion.get(segment.region) ?? [];
    rows.push(segment);
    byRegion.set(segment.region, rows);
  }

  return [...byRegion.entries()]
    .map(([region, rows]) => ({
      region,
      value: weightedMedian(rows),
      listings: rows.reduce((sum, row) => sum + row.listings, 0),
    }))
    .filter((stat): stat is RegionStat => stat.value !== null);
}

function cityRegions(options: ModelOptions): Map<string, string> {
  const result = new Map<string, string>();
  for (const [region, cities] of Object.entries(options.tree)) {
    for (const city of Object.keys(cities)) result.set(city, region);
  }
  return result;
}

function mapCenter(points: PlacePoint[]): [number, number] {
  if (points.length === 0) return [26.5, 31.2];
  const lat = points.reduce((sum, point) => sum + point.lat, 0) / points.length;
  const lng = points.reduce((sum, point) => sum + point.lng, 0) / points.length;
  return [lat, lng];
}

function normalize(value: number, min: number, max: number): number {
  if (max <= min) return 0.5;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

function markerColor(normalized: number): string {
  const hue = normalized <= 0.5 ? 140 - normalized * 200 : 40 - (normalized - 0.5) * 80;
  return `hsl(${Math.round(hue)}, 84%, 42%)`;
}

function markerRadius(normalized: number, kind: MapMarker["kind"]): number {
  return kind === "region" ? Math.round(13 + normalized * 11) : Math.round(6 + normalized * 6);
}

export function MapPage() {
  const navigate = useNavigate();
  const [selected, setSelected] = useState<string | null>(null);
  const placesQuery = useQuery({ queryKey: ["places"], queryFn: getPlaces });
  const segmentsQuery = useQuery({ queryKey: ["segments"], queryFn: getSegments });
  const optionsQuery = useQuery({ queryKey: ["model-options"], queryFn: getModelOptions, staleTime: Infinity });

  const isPending = placesQuery.isPending || segmentsQuery.isPending || optionsQuery.isPending;
  const hasError = placesQuery.isError || segmentsQuery.isError || optionsQuery.isError;
  const errors = [placesQuery.error?.message, segmentsQuery.error?.message, optionsQuery.error?.message].filter(
    (message): message is string => Boolean(message),
  );

  const stats = useMemo(() => regionStatsFrom(segmentsQuery.data?.segments ?? []), [segmentsQuery.data]);
  const statByRegion = useMemo(() => new Map(stats.map((stat) => [stat.region, stat])), [stats]);
  const cityToRegion = useMemo(() => (optionsQuery.data ? cityRegions(optionsQuery.data) : new Map()), [optionsQuery.data]);

  const markers = useMemo<MapMarker[]>(() => {
    if (!placesQuery.data) return [];
    const regionMarkers = placesQuery.data.regions.flatMap((place) => {
      const stat = statByRegion.get(place.name);
      if (!stat) return [];
      return [{
        key: `region:${place.name}`,
        name: place.name,
        kind: "region" as const,
        lat: place.lat,
        lng: place.lng,
        region: place.name,
        value: stat.value,
        listings: stat.listings,
      }];
    });

    const cityMarkers = placesQuery.data.cities.flatMap((place) => {
      const region = cityToRegion.get(place.name);
      if (!region) return [];
      const stat = statByRegion.get(region);
      if (!stat) return [];
      return [{
        key: `city:${place.name}`,
        name: place.name,
        kind: "city" as const,
        lat: place.lat,
        lng: place.lng,
        region,
        city: place.name,
        value: stat.value,
        listings: stat.listings,
      }];
    });

    return [...regionMarkers, ...cityMarkers];
  }, [placesQuery.data, statByRegion, cityToRegion, optionsQuery.data]);

  const values = markers.map((marker) => marker.value);
  const minValue = values.length ? Math.min(...values) : 0;
  const maxValue = values.length ? Math.max(...values) : 0;
  const center = useMemo(
    () => mapCenter([...(placesQuery.data?.regions ?? []), ...(placesQuery.data?.cities ?? [])]),
    [placesQuery.data],
  );
  const selectedMarker = markers.find((marker) => marker.key === selected) ?? null;

  const handleRetry = () => {
    void placesQuery.refetch();
    void segmentsQuery.refetch();
    void optionsQuery.refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-[0.14em] text-primary">MARKET INTELLIGENCE</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight lg:text-[40px]">Map</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Approximate region prices and key city centers from the listing dataset.
        </p>
      </div>

      {hasError ? (
        <FormBanner
          variant="error"
          title="Couldn’t load map data"
          action={
            <Button type="button" variant="outline" size="sm" onClick={handleRetry}>
              Retry
            </Button>
          }
        >
          {errors.length ? errors.join(" ") : "Please try again."}
        </FormBanner>
      ) : isPending ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]" aria-busy>
          <div className="min-w-0 rounded-xl border bg-white p-4 lg:p-6">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="mt-4 h-[420px] w-full rounded-lg lg:h-[600px]" />
          </div>
          <Skeleton className="h-[320px] rounded-xl" />
        </div>
      ) : markers.length === 0 ? (
        <div className="rounded-xl border bg-white p-6 text-sm text-muted-foreground" role="status">
          No map markers are available for the current data.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="min-w-0 rounded-xl border bg-white p-4 lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Price map</h2>
              <p className="text-xs text-muted-foreground">
                {placesQuery.data?.regions.length} regions · {placesQuery.data?.cities.length} key cities
              </p>
            </div>

            <div className="mt-4 h-[420px] w-full overflow-hidden rounded-lg border lg:h-[600px]">
              <MapContainer center={center} zoom={6} scrollWheelZoom className="h-full w-full">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {markers.map((marker) => {
                  const normalized = normalize(marker.value, minValue, maxValue);
                  const color = markerColor(normalized);
                  const isSelected = selected === marker.key;
                  return (
                    <CircleMarker
                      key={marker.key}
                      center={[marker.lat, marker.lng]}
                      radius={markerRadius(normalized, marker.kind)}
                      pathOptions={{
                        color: isSelected ? "#111827" : color,
                        fillColor: color,
                        fillOpacity: isSelected ? 1 : 0.85,
                        weight: isSelected ? 3 : 2,
                      }}
                      eventHandlers={{ click: () => setSelected(marker.key) }}
                    >
                      <Tooltip direction="top" offset={[0, -10]} opacity={0.95}>
                        {marker.name}
                      </Tooltip>
                      <Popup>
                        <div className="min-w-[220px] max-w-[280px] space-y-2 p-1 text-sm">
                          <p className="font-semibold">{marker.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {marker.kind === "region" ? "Region" : `Key city · ${marker.region}`}
                          </p>
                          <dl className="space-y-1 text-xs text-muted-foreground">
                            <div className="flex justify-between gap-4">
                              <dt>Median price / m²</dt>
                              <dd className="font-medium tabular-nums text-foreground">{formatEgp(marker.value)}</dd>
                            </div>
                            <div className="flex justify-between gap-4">
                              <dt>Region listings</dt>
                              <dd className="font-medium tabular-nums text-foreground">
                                {formatInteger(marker.listings)}
                              </dd>
                            </div>
                          </dl>
                          <p className="text-xs text-muted-foreground">Approximate region value</p>
                          <Button
                            type="button"
                            size="sm"
                            className="mt-1 w-full"
                            onClick={() =>
                              navigate(
                                `/predict?region=${encodeURIComponent(marker.region)}` +
                                  (marker.city ? `&city=${encodeURIComponent(marker.city)}` : ""),
                              )
                            }
                          >
                            Estimate a price here
                          </Button>
                        </div>
                      </Popup>
                    </CircleMarker>
                  );
                })}
              </MapContainer>
            </div>

            <div className="mt-4 flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>Larger circles are regions; smaller circles are key cities. Warmer colors mean higher price per m².</span>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-emerald-500" />
                  Lower
                </span>
                <span
                  className="h-2 w-24 rounded-full"
                  style={{
                    background: "linear-gradient(to right, hsl(140, 84%, 42%), hsl(40, 84%, 42%), hsl(0, 84%, 42%))",
                  }}
                />
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-red-500" />
                  Higher
                </span>
              </div>
            </div>
            {placesQuery.data ? (
              <p className="mt-3 text-xs text-muted-foreground">{placesQuery.data.note}</p>
            ) : null}
          </section>

          <aside className="min-w-0 rounded-xl border bg-white p-6">
            <p className="text-xs font-medium tracking-[0.14em] text-primary">SELECTED POINT</p>
            {selectedMarker ? (
              <>
                <h2 className="mt-3 break-words text-xl font-semibold">{selectedMarker.name}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedMarker.kind === "region" ? "Region marker" : `Key city in ${selectedMarker.region}`}
                </p>
                <dl className="mt-6 space-y-5">
                  <div>
                    <dt className="text-xs text-muted-foreground">Approximate median price / m²</dt>
                    <dd className="mt-1 break-words text-sm font-medium tabular-nums">
                      {formatEgp(selectedMarker.value)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Region listings</dt>
                    <dd className="mt-1 text-sm font-medium tabular-nums">
                      {formatInteger(selectedMarker.listings)}
                    </dd>
                  </div>
                </dl>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-6 h-11 w-full rounded-lg"
                  onClick={() =>
                    navigate(
                      `/predict?region=${encodeURIComponent(selectedMarker.region)}` +
                        (selectedMarker.city ? `&city=${encodeURIComponent(selectedMarker.city)}` : ""),
                    )
                  }
                >
                  Estimate a price here
                </Button>
              </>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Select a marker to see its approximate price and listing count here.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
