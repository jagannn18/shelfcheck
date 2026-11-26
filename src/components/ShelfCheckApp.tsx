"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent } from "react";

import type {
  AvailabilityView,
  GenericSummary,
  ReportResponse,
  SearchResponse,
} from "@/types";

/**
 * Default map centre, used until the shopper shares their location. It points
 * at the area the sample data covers so a fresh clone shows something real.
 */
const FALLBACK_POINT = { lat: 12.9784, lng: 77.6408, label: "Indiranagar, Bengaluru" };

const RADIUS_CHOICES = [1, 3, 5] as const;

type Coords = { lat: number; lng: number; label: string };

type Motion = "none" | "all" | "one";

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

export function ShelfCheckApp() {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GenericSummary[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [generic, setGeneric] = useState<GenericSummary | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(3);
  const [coords, setCoords] = useState<Coords>(FALLBACK_POINT);

  const [view, setView] = useState<AvailabilityView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [motion, setMotion] = useState<Motion>("none");
  const [changedKey, setChangedKey] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  // Set when a selection has already filled the input, so the suggestion
  // effect does not immediately re-query for the text it just wrote.
  const skipNextSuggest = useRef(false);

  const announce = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) clearTimeout(toastTimer.current);
    };
  }, []);

  /* Suggestions ----------------------------------------------------------- */

  useEffect(() => {
    if (skipNextSuggest.current) {
      skipNextSuggest.current = false;
      return;
    }

    const term = query.trim();
    if (term.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/medicines/search?q=${encodeURIComponent(term)}`, {
        signal: controller.signal,
      })
        .then((response) => (response.ok ? response.json() : Promise.reject(response)))
        .then((body: SearchResponse) =>
          setSuggestions(Array.isArray(body.results) ? body.results : []),
        )
        .catch(() => {
          /* A failed suggestion lookup should stay silent; search still works. */
        });
    }, 180);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query]);

  /* Availability ---------------------------------------------------------- */

  const loadAvailability = useCallback(
    async (
      target: GenericSummary,
      selectedBrandId: string | null,
      selectedRadius: number,
      point: Coords,
      nextMotion: Motion,
      highlightKey: string | null = null,
    ) => {
      // Changing the radius twice quickly must not let the slower response win.
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;

      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        genericId: target.id,
        lat: String(point.lat),
        lng: String(point.lng),
        radiusKm: String(selectedRadius),
      });
      if (selectedBrandId !== null) params.set("brandId", selectedBrandId);

      try {
        const response = await fetch(`/api/availability?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          setError(await readError(response, "Could not load availability."));
          return;
        }

        const next = (await response.json()) as AvailabilityView;
        if (controller.signal.aborted) return;

        setMotion(nextMotion);
        setChangedKey(highlightKey);
        setView(next);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setError("Could not reach the server. Check your connection and try again.");
      } finally {
        // Only the newest request owns the spinner.
        if (inFlight.current === controller) {
          inFlight.current = null;
          setLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (generic === null) return;
    void loadAvailability(generic, brandId, radiusKm, coords, "all");
  }, [generic, brandId, radiusKm, coords, loadAvailability]);

  /* Actions --------------------------------------------------------------- */

  function selectGeneric(next: GenericSummary) {
    skipNextSuggest.current = true;
    setGeneric(next);
    setBrandId(null);
    setQuery(`${next.name} ${next.strengthLabel}`);
    setSuggestions([]);
    setShowSuggestions(false);
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setShowSuggestions(false);
    const first = suggestions[0];
    if (first !== undefined) selectGeneric(first);
  }

  function useMyLocation() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      announce("This browser cannot share a location. Using the default area.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: "your location",
        });
        announce("Using your location.");
      },
      () => announce("Location was not shared. Using the default area."),
      { timeout: 8000, maximumAge: 300_000 },
    );
  }

  async function report(
    storeId: string,
    reportBrandId: string,
    status: "IN_STOCK" | "OUT_OF_STOCK",
  ) {
    const key = `${storeId}|${reportBrandId}`;
    setPendingKey(key);

    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeId, brandId: reportBrandId, status }),
      });

      if (!response.ok) {
        announce(await readError(response, "Could not save that report."));
        return;
      }

      const body = (await response.json()) as ReportResponse;
      announce(body.message);

      // Refetch rather than patching the one row: a report can also change
      // which store is the best bet, and a stale headline that contradicts the
      // tag the shopper just set would undermine the whole point.
      if (generic !== null) {
        await loadAvailability(generic, brandId, radiusKm, coords, "one", key);
      }
    } catch {
      announce("Could not reach the server. Your report was not saved.");
    } finally {
      setPendingKey(null);
    }
  }

  /* Render ---------------------------------------------------------------- */

  const brands = generic?.brands ?? [];
  // Counts tags across all shelves to stagger their entrance. Mutated during
  // render on purpose: it is reset on every render, including StrictMode's
  // double render, so it cannot drift.
  let tagIndex = 0;

  return (
    <>
      <form className="search" onSubmit={onSubmit} autoComplete="off" role="search">
        <label htmlFor="medicine">Medicine or brand name</label>
        <div className="search-row">
          <input
            id="medicine"
            type="search"
            value={query}
            placeholder="For example, paracetamol 650"
            onChange={(event) => {
              setQuery(event.target.value);
              setShowSuggestions(true);
            }}
            onFocus={() => setShowSuggestions(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setShowSuggestions(false);
            }}
          />
          <button type="submit">Search</button>
        </div>

        {showSuggestions && suggestions.length > 0 ? (
          <ul className="suggest">
            {suggestions.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => selectGeneric(item)}>
                  <span>
                    {item.name} {item.strengthLabel}
                  </span>
                  <small>
                    {item.form}
                    {item.brands.length > 0
                      ? `, sold as ${item.brands.map((brand) => brand.name).join(" or ")}`
                      : ""}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>

      <div className="picks">
        <button type="button" className="pick" onClick={useMyLocation}>
          Use my location
        </button>
        <span className="note" style={{ alignSelf: "center" }}>
          Searching near {coords.label}
        </span>
      </div>

      <section className="results" data-motion={motion} aria-busy={loading}>
        {error !== null ? <p className="empty">{error}</p> : null}

        {error === null && generic === null ? (
          <p className="empty">
            Start typing a medicine name to see what nearby pharmacies have reported.
          </p>
        ) : null}

        {error === null && generic !== null && view !== null ? (
          <>
            <h2>
              {view.generic.name} {view.generic.strengthLabel}
            </h2>
            <p className="product-note">
              {view.generic.requiresPrescription
                ? `Prescription medicine, Schedule ${view.generic.scheduleClass}.`
                : "Over the counter."}{" "}
              {view.generic.form}
              {view.generic.brands.length > 0
                ? `, sold as ${view.generic.brands.map((brand) => brand.name).join(" or ")}.`
                : "."}
            </p>

            {view.generic.requiresPrescription ? (
              <p className="rx">
                Pharmacies will ask for a valid prescription. ShelfCheck shows
                availability only and cannot reserve or sell this medicine.
              </p>
            ) : null}

            <div className="controls">
              <div className="seg" role="group" aria-label="Search radius">
                {RADIUS_CHOICES.map((km) => (
                  <button
                    key={km}
                    type="button"
                    aria-pressed={km === radiusKm}
                    onClick={() => setRadiusKm(km)}
                  >
                    Within {km} km
                  </button>
                ))}
              </div>

              {brands.length > 1 ? (
                <div className="seg" role="group" aria-label="Brand">
                  <button
                    type="button"
                    aria-pressed={brandId === null}
                    onClick={() => setBrandId(null)}
                  >
                    All brands
                  </button>
                  {brands.map((brand) => (
                    <button
                      key={brand.id}
                      type="button"
                      aria-pressed={brandId === brand.id}
                      onClick={() => setBrandId(brand.id)}
                    >
                      {brand.name}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            <p className="count">
              {view.storeCount === 1
                ? `1 pharmacy within ${view.radiusKm} km, nearest first.`
                : `${view.storeCount} pharmacies within ${view.radiusKm} km, nearest first.`}
            </p>

            <section className="best">
              <h3>{view.bestBet.headline}</h3>
              <p>{view.bestBet.detail}</p>
              {view.bestBet.store !== null ? (
                <a className="btn" href={`tel:${view.bestBet.store.phone}`}>
                  Call {view.bestBet.store.name}
                </a>
              ) : null}
            </section>

            {view.shelves.map((shelf) => (
              <section className="shelf" key={shelf.store.id}>
                <div className="shelf-head">
                  <h3>{shelf.store.name}</h3>
                  <p className="meta">
                    {shelf.distanceKm} km away
                    <a
                      className="call"
                      href={`tel:${shelf.store.phone}`}
                      aria-label={`Call ${shelf.store.name}`}
                    >
                      Call
                    </a>
                  </p>
                </div>

                <ul className="rows">
                  {shelf.items.map((item) => {
                    const key = `${shelf.store.id}|${item.brand.id}`;
                    const delay = Math.min(tagIndex++, 8) * 70;
                    return (
                      <li
                        key={key}
                        className={changedKey === key ? "row-changed" : undefined}
                        style={{ "--d": `${delay}ms` } as CSSProperties}
                      >
                        <div className="row-top">
                          <span className="brand">{item.brand.name}</span>
                          <span className={`tag tag-${item.confidence}`}>{item.label}</span>
                        </div>
                        <p className="detail">{item.detail}</p>
                        <div className="actions">
                          <button
                            type="button"
                            disabled={pendingKey === key}
                            onClick={() => void report(shelf.store.id, item.brand.id, "IN_STOCK")}
                          >
                            Report in stock
                          </button>
                          <button
                            type="button"
                            disabled={pendingKey === key}
                            onClick={() =>
                              void report(shelf.store.id, item.brand.id, "OUT_OF_STOCK")
                            }
                          >
                            Report out of stock
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}

            {view.shelves.length === 0 ? (
              <p className="empty">
                No pharmacies are listed within {view.radiusKm} km yet. Try a wider radius.
              </p>
            ) : null}
          </>
        ) : null}

        {error === null && generic !== null && view === null && loading ? (
          <p className="status-line">Checking nearby pharmacies…</p>
        ) : null}
      </section>

      <div aria-live="polite" role="status">
        {toast !== null ? <p className="toast">{toast}</p> : <span className="sr-only" />}
      </div>
    </>
  );
}
