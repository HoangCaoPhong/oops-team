import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import type { FeatureCollection } from 'geojson';
import type { Map as LeafletMap, Marker } from 'leaflet';
import type { ContestLocation } from './locations';
// Natural Earth 1:110m Admin 0 v5.1.2, public domain.
import geography from './southeast-asia.json';
import 'leaflet/dist/leaflet.css';
import './contest-map.css';

const vietnam: [[number, number], [number, number]] = [
  [8.3, 102],
  [23.5, 114.5],
];
const overviewPadding = {
  paddingTopLeft: [16, 20] as [number, number],
  paddingBottomRight: [56, 34] as [number, number],
  animate: false,
};
// Approximate label positions from Vietnam's offshore geographic names catalogue (TT 33/2024/TT-BTNMT).
const archipelagos: { center: [number, number]; vi: string; en: string }[] = [
  { center: [16.47, 112.23], vi: 'QĐ Hoàng Sa', en: 'Hoàng Sa Islands' },
  { center: [8.81, 114.01], vi: 'QĐ Trường Sa', en: 'Trường Sa Islands' },
];
type Focus = { location: ContestLocation | null };

export default function ContestMapViewport({
  places,
  focus,
  lang,
  onSelect,
  onReset,
}: {
  places: ContestLocation[];
  focus: Focus;
  lang: 'vi' | 'en';
  onSelect: (location: ContestLocation) => void;
  onReset: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<LeafletMap | null>(null);
  const [zoom, setZoom] = useState(0);
  const [tileStatus, setTileStatus] = useState<
    'loading' | 'ready' | 'unavailable'
  >('loading');
  const [mapError, setMapError] = useState(false);
  const vi = lang === 'vi';
  const local =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const portable = import.meta.env.VITE_ROUTER === 'memory';

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let instance: LeafletMap | undefined;
    let cancelled = false;
    let sizeObserver: ResizeObserver | undefined;

    async function initialize() {
      const { map, geoJSON, tileLayer, circleMarker, marker, divIcon } =
        await import('leaflet');
      if (cancelled || !element) return;
      const view = map(element, {
        zoomControl: false,
        attributionControl: false,
        scrollWheelZoom: false,
        minZoom: 3,
        maxZoom: 18,
        zoomSnap: 0.25,
      });
      instance = view;
      view.fitBounds(vietnam, overviewPadding);
      const pane = view.createPane('overview');
      pane.style.zIndex = '180';
      geoJSON(geography as FeatureCollection, {
        pane: 'overview',
        interactive: false,
        style: (feature) => ({
          color: feature?.properties?.code === 'VNM' ? '#5e806a' : '#92a69b',
          fillColor:
            feature?.properties?.code === 'VNM' ? '#e0eed9' : '#bfcdc3',
          fillOpacity: 1,
          weight: 1,
        }),
      }).addTo(view);

      if (!portable) {
        let receivedTiles = 0;
        tileLayer(
          local
            ? 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png'
            : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
          {
            maxZoom: 18,
            noWrap: true,
            updateWhenIdle: true,
          },
        )
          .on('loading', () => {
            receivedTiles = 0;
          })
          .on('tileload', () => {
            receivedTiles += 1;
          })
          .on('load', () =>
            setTileStatus(receivedTiles ? 'ready' : 'unavailable'),
          )
          .addTo(view);
      }

      for (const island of archipelagos) {
        circleMarker(island.center, {
          radius: 3,
          weight: 1,
          color: '#fff',
          fillColor: '#205b75',
          fillOpacity: 1,
          interactive: false,
        })
          .bindTooltip(island[lang], {
            permanent: true,
            direction: 'top',
            offset: [0, -5],
            className: 'contest-map-island-label',
          })
          .addTo(view);
      }

      const markers: Marker[] = places
        .filter((place) => place.contests.length)
        .map((place) => {
          const pin = document.createElement('span');
          pin.textContent = String(place.contests.length);
          pin.setAttribute('aria-hidden', 'true');
          const title =
            place[lang] +
            ' · ' +
            place.contests.length +
            (vi
              ? ' cuộc thi'
              : place.contests.length === 1
                ? ' contest'
                : ' contests');
          return marker(place.center, {
            title,
            alt: title,
            icon: divIcon({
              html: pin,
              className: 'contest-map-pin',
              iconSize: [30, 36],
              iconAnchor: [15, 32],
            }),
          })
            .bindTooltip(title, { direction: 'top', offset: [0, -30] })
            .on('click', () => onSelect(place))
            .addTo(view);
        });
      for (const pin of markers) {
        pin.getElement()?.setAttribute('aria-label', pin.options.title ?? '');
      }
      view.on('zoomend', () => setZoom(view.getZoom()));
      sizeObserver = new ResizeObserver(() =>
        view.invalidateSize({ pan: false, debounceMoveend: true }),
      );
      sizeObserver.observe(element);
      setZoom(view.getZoom());
      setMap(view);
    }

    const intersection = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        intersection.disconnect();
        void initialize().catch(() => {
          if (!cancelled) setMapError(true);
        });
      },
      { rootMargin: '120px' },
    );
    intersection.observe(element);

    return () => {
      cancelled = true;
      intersection.disconnect();
      sizeObserver?.disconnect();
      instance?.remove();
    };
  }, [lang, local, onSelect, places, portable, vi]);

  useEffect(() => {
    if (!map) return;
    const location = focus.location;
    if (!location) {
      map.fitBounds(vietnam, overviewPadding);
      return;
    }
    map.setView(location.center, 12, { animate: false });
  }, [focus, map]);

  return (
    <>
      <div className="relative isolate overflow-hidden rounded-xl border border-white/15">
        <div
          ref={root}
          className="contest-map-canvas h-72 w-full sm:h-80"
          role="region"
          aria-label={
            vi ? 'Bản đồ tương tác Việt Nam' : 'Interactive map of Vietnam'
          }
          data-zoom={zoom || undefined}
        />
        {map && (
          <div className="absolute top-2 left-2 z-[500] flex flex-col gap-1">
            {[
              {
                Icon: Plus,
                label: vi ? 'Phóng to' : 'Zoom in',
                action: () => map.zoomIn(),
                disabled: zoom >= 18,
              },
              {
                Icon: Minus,
                label: vi ? 'Thu nhỏ' : 'Zoom out',
                action: () => map.zoomOut(),
                disabled: zoom <= 3,
              },
              {
                Icon: LocateFixed,
                label: vi ? 'Xem toàn Việt Nam' : 'Show all of Vietnam',
                action: onReset,
              },
            ].map(({ Icon, label, action, disabled }) => (
              <button
                key={label}
                type="button"
                className="contest-map-control"
                aria-label={label}
                title={label}
                onClick={action}
                disabled={disabled}
              >
                <Icon size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <div className="absolute right-0 bottom-0 z-[500] rounded-tl bg-[#17232e]/95 px-1.5 py-0.5 text-[10px] text-white">
          <a
            href="https://www.naturalearthdata.com/"
            target="_blank"
            rel="noreferrer"
            className="hover:underline"
          >
            Natural Earth
          </a>
          {local && !portable && (
            <>
              {' · '}
              <a
                href="https://stadiamaps.com/"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                © Stadia Maps
              </a>
              {' · '}
              <a
                href="https://openmaptiles.org/"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                © OpenMapTiles
              </a>
            </>
          )}
          {!portable && (
            <>
              {' '}
              ·{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                © OpenStreetMap
              </a>
            </>
          )}
        </div>
      </div>
      {(mapError || tileStatus === 'unavailable' || portable) && (
        <p className="text-xs text-white/70">
          {mapError
            ? vi
              ? 'Địa điểm vẫn xem được trong danh sách bên dưới.'
              : 'Locations are still available in the list below.'
            : vi
              ? 'Đang dùng nền bản đồ tổng quan.'
              : 'Showing the overview map.'}
        </p>
      )}
    </>
  );
}
