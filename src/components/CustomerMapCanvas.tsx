import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, Crosshair, Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { CustomerRow } from '../types/customer';
import { parseGPS } from '../utils/customerParsing';

interface CustomerMapCanvasProps {
  rows: CustomerRow[];
  allRowsCount: number;
  selectedUid: string | null;
  selectedCustomer: CustomerRow | null;
  pickTarget: 'customer' | 'dsBox' | null;
  pin: { lat: number; lng: number } | null;
  dsBoxPin: { lat: number; lng: number } | null;
  fitTrigger: number;
  centerTrigger: { uid: string; seq: number } | null;
  theme: 'light' | 'dark';
  onSelectCustomer: (uid: string) => void;
  onPickLocation: (lat: number, lng: number) => void;
}

type MapStyleMode = 'roadmap' | 'hybrid' | 'terrain';

const NEPAL_CENTER = { lat: 28.3949, lng: 84.124 };
const NEPAL_BOUNDS = {
  south: 26.347,
  west: 80.058,
  north: 30.447,
  east: 88.201,
};

const API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface DsBoxNode {
  key: string;
  lat: number;
  lng: number;
  label: string;
  isSelected: boolean;
}

interface DropLineSpec {
  id: string;
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  isSelected: boolean;
  isPreview?: boolean;
}

interface CustomerMarkerItemProps {
  row: CustomerRow;
  isSelected: boolean;
  showInfo: boolean;
  customerColor: string;
  surfaceColor: string;
  ringColor: string;
  onSelect: (uid: string) => void;
  onCloseInfo: () => void;
}

const CustomerMarkerItem: React.FC<CustomerMarkerItemProps> = ({
  row,
  isSelected,
  showInfo,
  customerColor,
  surfaceColor,
  ringColor,
  onSelect,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (row.lat == null || row.lng == null) return null;

  const isActive = row.status === 'Active';
  const fill = isActive ? customerColor : surfaceColor;
  const stroke = isActive ? surfaceColor : customerColor;
  const strokeWidth = isActive ? 1.5 : 2.2;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: row.lat, lng: row.lng }}
        anchorPoint={['50%', '50%']}
        zIndex={isSelected ? 40 : 20}
        title={`${row.name}${row.cid ? ` (${row.cid})` : ''}`}
        onClick={() => onSelect(row.uid)}
      >
        <div
          className="relative flex cursor-pointer items-center justify-center"
          style={{ width: isSelected ? 28 : 18, height: isSelected ? 28 : 18 }}
        >
          {isSelected && (
            <span
              className="absolute inset-0 rounded-full"
              style={{ border: `2.5px solid ${ringColor}` }}
            />
          )}
          <svg
            width={isSelected ? 18 : 15}
            height={isSelected ? 18 : 15}
            viewBox="0 0 18 18"
            aria-hidden="true"
            className="drop-shadow-sm"
          >
            {row.type === 'Fiber' ? (
              <circle cx="9" cy="9" r="6" fill={fill} stroke={stroke} strokeWidth={strokeWidth} />
            ) : row.type === 'FTTH' ? (
              <polygon
                points="9,1.5 16.5,9 9,16.5 1.5,9"
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
            ) : (
              <polygon
                points="9,2 16,15 2,15"
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
              />
            )}
          </svg>
        </div>
      </AdvancedMarker>

      {showInfo && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={onCloseInfo}
          headerDisabled={false}
        >
          <div className="min-w-[160px] pr-1 text-xs leading-snug text-slate-900">
            <div className="font-semibold text-slate-950">
              {row.name}
              {row.cid ? ` (${row.cid})` : ''}
            </div>
            <div className="mt-0.5 text-slate-700">
              {row.type} · {row.status}
            </div>
            <div className="text-slate-600">{row.branch}</div>
            {(row.odfName || row.odfColorCode) && (
              <div className="mt-0.5 text-slate-600">
                ODF: {[row.odfName, row.odfColorCode].filter(Boolean).join(' · ')}
              </div>
            )}
            {row.sw && <div className="text-slate-600">DS: {row.sw}</div>}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface DsDropPolylinesProps {
  lines: DropLineSpec[];
  color: string;
}

const DsDropPolylines: React.FC<DsDropPolylinesProps> = ({ lines, color }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    for (const p of polylinesRef.current) {
      p.setMap(null);
    }
    polylinesRef.current = [];

    if (!map || !mapsLib || lines.length === 0) return;

    const dashSymbol: google.maps.Symbol = {
      path: 'M 0,-1 0,1',
      strokeOpacity: 1,
      strokeColor: color,
      scale: 2.2,
    };

    const created = lines.map((line) => {
      const solid = line.isSelected && !line.isPreview;
      return new mapsLib.Polyline({
        map,
        path: [line.from, line.to],
        clickable: false,
        geodesic: true,
        zIndex: solid ? 15 : 10,
        strokeColor: color,
        strokeOpacity: solid ? 0.98 : 0,
        strokeWeight: solid ? 3 : 2,
        icons: solid
          ? undefined
          : [
              {
                icon: dashSymbol,
                offset: '0',
                repeat: '11px',
              },
            ],
      });
    });

    polylinesRef.current = created;

    return () => {
      for (const p of created) {
        p.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, [map, mapsLib, lines, color]);

  return null;
};

interface MapControllerProps {
  rows: CustomerRow[];
  fitTrigger: number;
  centerTrigger: { uid: string; seq: number } | null;
  zoomCommand: { delta: number; seq: number } | null;
  nepalTrigger: number;
  mapTypeId: MapStyleMode;
  pickTarget: 'customer' | 'dsBox' | null;
}

const MapController: React.FC<MapControllerProps> = ({
  rows,
  fitTrigger,
  centerTrigger,
  zoomCommand,
  nepalTrigger,
  mapTypeId,
  pickTarget,
}) => {
  const map = useMap();
  const initialFitDoneRef = useRef(false);

  const fitNepal = useCallback(() => {
    if (!map) return;
    map.fitBounds(NEPAL_BOUNDS, 24);
  }, [map]);

  const fitToData = useCallback(() => {
    if (!map) return;
    const coords: Array<[number, number]> = [];
    for (const r of rows) {
      if (r.lat != null && r.lng != null) {
        coords.push([r.lat, r.lng]);
      }
      if (r.lastDsBoxGps) {
        const ds = parseGPS(r.lastDsBoxGps);
        if (ds) coords.push(ds);
      }
    }
    if (coords.length === 0) {
      fitNepal();
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const [lat, lng] of coords) {
      bounds.extend({ lat, lng });
    }
    if (coords.length === 1) {
      map.setCenter({ lat: coords[0][0], lng: coords[0][1] });
      map.setZoom(16);
    } else {
      map.fitBounds(bounds, 48);
    }
  }, [map, rows, fitNepal]);

  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapTypeId);
  }, [map, mapTypeId]);

  useEffect(() => {
    if (!map) return;
    map.setOptions({
      draggableCursor: pickTarget ? 'crosshair' : undefined,
    });
  }, [map, pickTarget]);

  // Fit once on mount
  useEffect(() => {
    if (!map || initialFitDoneRef.current) return;
    initialFitDoneRef.current = true;
    fitToData();
  }, [map, fitToData]);

  // Fit when fitTrigger increments (file load, filter, reset, toolbar Fit all)
  useEffect(() => {
    if (fitTrigger > 0) {
      fitToData();
    }
  }, [fitTrigger, fitToData]);

  // Reset to Nepal overview
  useEffect(() => {
    if (nepalTrigger > 0) {
      fitNepal();
    }
  }, [nepalTrigger, fitNepal]);

  // Center on a specific customer row
  useEffect(() => {
    if (!map || !centerTrigger) return;
    const target = rows.find((r) => r.uid === centerTrigger.uid);
    if (target && target.lat != null && target.lng != null) {
      map.panTo({ lat: target.lat, lng: target.lng });
      const currentZoom = map.getZoom() ?? 7;
      if (currentZoom < 15) {
        map.setZoom(16);
      }
    }
  }, [map, centerTrigger, rows]);

  // Toolbar Zoom +/- buttons
  useEffect(() => {
    if (!map || !zoomCommand) return;
    const current = map.getZoom() ?? 7;
    map.setZoom(Math.min(21, Math.max(3, current + zoomCommand.delta)));
  }, [map, zoomCommand]);

  return null;
};

export const CustomerMapCanvas: React.FC<CustomerMapCanvasProps> = ({
  rows,
  allRowsCount,
  selectedUid,
  selectedCustomer,
  pickTarget,
  pin,
  dsBoxPin,
  fitTrigger,
  centerTrigger,
  theme,
  onSelectCustomer,
  onPickLocation,
}) => {
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [mapTypeId, setMapTypeId] = useState<MapStyleMode>('roadmap');
  const [localFitTrigger, setLocalFitTrigger] = useState(0);
  const [nepalTrigger, setNepalTrigger] = useState(0);
  const [zoomCommand, setZoomCommand] = useState<{ delta: number; seq: number } | null>(null);
  const [infoOpenUid, setInfoOpenUid] = useState<string | null>(null);

  useEffect(() => {
    if (!isMapFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMapFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMapFullscreen]);

  // Sync InfoWindow with external selection when clicking a customer on the map
  useEffect(() => {
    if (selectedUid) {
      setInfoOpenUid(selectedUid);
    } else {
      setInfoOpenUid(null);
    }
  }, [selectedUid]);

  const palette = useMemo(
    () =>
      theme === 'dark'
        ? {
            customer: '#22c55e',
            dsBox: '#3b82f6',
            dsLine: '#fb923c',
            surface: '#13201f',
            ring: '#e5eeed',
          }
        : {
            customer: '#16a34a',
            dsBox: '#2563eb',
            dsLine: '#f97316',
            surface: '#ffffff',
            ring: '#122020',
          },
    [theme]
  );

  const validCustomerRows = useMemo(
    () => rows.filter((r) => r.lat != null && r.lng != null),
    [rows]
  );

  const { dsBoxes, dropLines } = useMemo(() => {
    const boxDict: Record<string, DsBoxNode> = {};
    const lines: DropLineSpec[] = [];

    for (const r of rows) {
      const dsCoords = r.lastDsBoxGps ? parseGPS(r.lastDsBoxGps) : null;
      if (!dsCoords) continue;
      const isSelected = r.uid === selectedUid;
      const boxKey = `${dsCoords[0].toFixed(6)},${dsCoords[1].toFixed(6)}`;
      const existing = boxDict[boxKey];
      if (!existing || isSelected) {
        boxDict[boxKey] = {
          key: boxKey,
          lat: dsCoords[0],
          lng: dsCoords[1],
          label: r.sw ? `DS: ${r.sw}` : 'DS Box',
          isSelected,
        };
      }
      if (r.lat != null && r.lng != null) {
        lines.push({
          id: `line-${r.uid}`,
          from: { lat: dsCoords[0], lng: dsCoords[1] },
          to: { lat: r.lat, lng: r.lng },
          isSelected,
        });
      }
    }

    if (dsBoxPin && pin) {
      lines.push({
        id: 'line-form-preview',
        from: dsBoxPin,
        to: pin,
        isSelected: false,
        isPreview: true,
      });
    }

    return {
      dsBoxes: Object.values(boxDict),
      dropLines: lines,
    };
  }, [rows, selectedUid, dsBoxPin, pin]);

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      if (!pickTarget || !e.detail.latLng) return;
      const { lat, lng } = e.detail.latLng;
      setIsMapFullscreen(false);
      onPickLocation(lat, lng);
    },
    [pickTarget, onPickLocation]
  );

  const handleMarkerSelect = useCallback(
    (uid: string) => {
      if (pickTarget) return;
      onSelectCustomer(uid);
      setInfoOpenUid(uid);
    },
    [pickTarget, onSelectCustomer]
  );

  const combinedFitTrigger = fitTrigger + localFitTrigger;
  const hasAnyPoints =
    validCustomerRows.length > 0 || dsBoxes.length > 0 || Boolean(pin) || Boolean(dsBoxPin);

  return (
    <section
      className={
        isMapFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[var(--surface)] p-3 sm:p-4'
          : 'rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4'
      }
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-xs font-semibold tracking-wider text-[var(--muted)] uppercase">
            Customer locations · Nepal map
          </h2>
          <div
            role="group"
            aria-label="Map layer"
            className="inline-flex overflow-hidden rounded-md border border-[var(--line)] bg-[var(--surface2)]"
          >
            {(
              [
                ['roadmap', 'Road'],
                ['hybrid', 'Satellite'],
                ['terrain', 'Terrain'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setMapTypeId(mode)}
                className={`cursor-pointer px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                  mapTypeId === mode
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {pickTarget && (
            <span className="text-xs font-medium text-[var(--accent)]">
              {pickTarget === 'dsBox'
                ? 'Click anywhere on the Nepal map to set Last DS Box GPS'
                : 'Click anywhere on the Nepal map to set customer GPS coordinates'}
            </span>
          )}
          {isMapFullscreen && (
            <button
              type="button"
              onClick={() => setIsMapFullscreen(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--fg)] whitespace-nowrap hover:bg-[var(--surface2)]"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Exit full screen
            </button>
          )}
        </div>
      </div>

      <div
        className={`relative w-full overflow-hidden rounded-md border border-[var(--line)] bg-[var(--surface2)] ${
          isMapFullscreen ? 'min-h-0 flex-1' : 'h-[440px] min-h-[440px] sm:h-[60vh]'
        }`}
      >
        {API_KEY ? (
          <APIProvider apiKey={API_KEY} libraries={['marker']} language="en" region="NP">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={NEPAL_CENTER}
              defaultZoom={7}
              colorScheme={theme === 'dark' ? ColorScheme.DARK : ColorScheme.LIGHT}
              gestureHandling="greedy"
              disableDefaultUI
              clickableIcons={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={handleMapClick}
              style={{ width: '100%', height: '100%' }}
              className="h-full w-full"
            >
              <MapController
                rows={rows}
                fitTrigger={combinedFitTrigger}
                centerTrigger={centerTrigger}
                zoomCommand={zoomCommand}
                nepalTrigger={nepalTrigger}
                mapTypeId={mapTypeId}
                pickTarget={pickTarget}
              />

              <DsDropPolylines lines={dropLines} color={palette.dsLine} />

              {dsBoxes.map((box) => (
                <AdvancedMarker
                  key={box.key}
                  position={{ lat: box.lat, lng: box.lng }}
                  anchorPoint={['50%', '50%']}
                  zIndex={box.isSelected ? 35 : 15}
                  title={box.label}
                >
                  <div className="relative flex items-center">
                    <div
                      style={{
                        width: box.isSelected ? 14 : 11,
                        height: box.isSelected ? 14 : 11,
                        backgroundColor: palette.dsBox,
                        border: `2px solid ${palette.surface}`,
                      }}
                      className="shadow-sm"
                    />
                    {box.isSelected && (
                      <span className="ml-1.5 rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--fg)] whitespace-nowrap shadow-sm">
                        {box.label}
                      </span>
                    )}
                  </div>
                </AdvancedMarker>
              ))}

              {validCustomerRows.map((r) => (
                <CustomerMarkerItem
                  key={r.uid}
                  row={r}
                  isSelected={r.uid === selectedUid}
                  showInfo={infoOpenUid === r.uid && !pickTarget}
                  customerColor={palette.customer}
                  surfaceColor={palette.surface}
                  ringColor={palette.ring}
                  onSelect={handleMarkerSelect}
                  onCloseInfo={() => setInfoOpenUid(null)}
                />
              ))}

              {/* Form preview pin for Customer GPS (Green crosshair) */}
              {pin && (
                <AdvancedMarker
                  position={pin}
                  anchorPoint={['50%', '50%']}
                  zIndex={50}
                  title="New Customer GPS"
                >
                  <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
                    <circle
                      cx="16"
                      cy="16"
                      r="9"
                      fill="none"
                      stroke={palette.customer}
                      strokeWidth="2.5"
                    />
                    <line x1="2" y1="16" x2="30" y2="16" stroke={palette.customer} strokeWidth="2.5" />
                    <line x1="16" y1="2" x2="16" y2="30" stroke={palette.customer} strokeWidth="2.5" />
                  </svg>
                </AdvancedMarker>
              )}

              {/* Form preview pin for Last DS Box GPS (Blue square) */}
              {dsBoxPin && (
                <AdvancedMarker
                  position={dsBoxPin}
                  anchorPoint={['50%', '50%']}
                  zIndex={50}
                  title="Last DS Box GPS"
                >
                  <div className="relative flex items-center">
                    <div
                      style={{
                        width: 14,
                        height: 14,
                        backgroundColor: palette.dsBox,
                        border: `2px solid ${palette.surface}`,
                      }}
                      className="shadow-md"
                    />
                    <span
                      style={{ color: palette.dsBox }}
                      className="ml-1.5 rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap shadow-sm"
                    >
                      Last DS Box
                    </span>
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>
          </APIProvider>
        ) : (
          <div className="flex h-full w-full items-center justify-center p-6 text-center text-sm text-[var(--muted)]">
            Google Maps API key is not configured. Set{' '}
            <code className="mx-1 rounded bg-[var(--surface)] px-1.5 py-0.5 font-mono text-xs text-[var(--fg)]">
              VITE_GOOGLE_MAPS_API_KEY
            </code>{' '}
            to view the interactive Nepal map.
          </div>
        )}

        {/* Map Controls */}
        <div className="absolute top-2.5 right-2.5 z-10 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setIsMapFullscreen((f) => !f)}
            aria-label={isMapFullscreen ? 'Exit map full screen' : 'Expand map full screen'}
            title={isMapFullscreen ? 'Exit map full screen' : 'Full screen map'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {isMapFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setZoomCommand((prev) => ({ delta: 1, seq: (prev?.seq ?? 0) + 1 }))}
            aria-label="Zoom in"
            title="Zoom in"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomCommand((prev) => ({ delta: -1, seq: (prev?.seq ?? 0) + 1 }))}
            aria-label="Zoom out"
            title="Zoom out"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLocalFitTrigger((c) => c + 1)}
            aria-label="Fit all points"
            title="Fit all customer locations"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Crosshair className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setNepalTrigger((c) => c + 1)}
            aria-label="Show full Nepal map"
            title="Show full Nepal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition-colors hover:bg-[var(--surface2)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            <Compass className="h-4 w-4" />
          </button>
        </div>

        {!hasAnyPoints && API_KEY && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-[var(--line)] bg-[var(--surface)]/95 px-2.5 py-1.5 text-xs text-[var(--muted)] shadow-sm">
            {allRowsCount > 0
              ? 'No customers with GPS match the current filters.'
              : 'Showing Nepal map. Add a customer with GPS or click "Pick on map".'}
          </div>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--gps-customer)]" />
          Customer (Green)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 bg-[var(--gps-ds)]" />
          DS Box (Blue)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-[var(--gps-line)]" />
          DS to Customer (Orange)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--gps-customer)]" />
          Fiber
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rotate-45 scale-75 bg-[var(--gps-customer)]" />
          FTTH
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-0 w-0 border-x-[5px] border-b-[9px] border-x-transparent"
            style={{ borderBottomColor: 'var(--gps-customer)' }}
          />
          Other type
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-[var(--muted)]" />
          Filled = active
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-[var(--muted)]" />
          Hollow = inactive
        </span>
        <span>
          {selectedCustomer ? `Selected: ${selectedCustomer.name}` : 'Scroll to zoom, drag to move'}
        </span>
      </div>
    </section>
  );
};
