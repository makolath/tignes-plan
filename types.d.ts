// Type definitions for Tignes & Val d'Isere 6-Day Snowboard Route Planner
// Enables full TypeScript checking (// @ts-check & tsc --noEmit) with zero build step.

declare namespace L {
  type LatLngTuple = [number, number];
  type LatLngExpression = LatLngTuple | LatLng;

  interface LatLng {
    lat: number;
    lng: number;
    distanceTo(other: LatLngExpression): number;
  }

  interface Point {
    x: number;
    y: number;
    add(other: Point): Point;
  }

  interface LatLngBounds {
    pad(bufferRatio: number): LatLngBounds;
    contains(other: LatLngBounds | LatLngExpression): boolean;
    getCenter(): LatLng;
  }

  interface LeafletMouseEvent {
    latlng: LatLng;
    originalEvent?: Event;
  }

  interface Renderer {}

  interface Layer {
    addTo(map: Map | LayerGroup): this;
    bindPopup(content: string): this;
    bindTooltip(content: string, options?: { sticky?: boolean }): this;
    openPopup(latlng?: LatLngExpression): this;
    closePopup(): this;
    setPopupContent(content: string): this;
    on(event: string, fn: (e: LeafletMouseEvent) => void): this;
  }

  interface Polyline extends Layer {}

  interface CircleMarker extends Layer {
    setLatLng(latlng: LatLngExpression): this;
    setRadius(radius: number): this;
  }

  interface Marker extends Layer {
    setLatLng(latlng: LatLngExpression): this;
  }

  interface TileLayer extends Layer {}

  interface LayerGroup {
    addTo(map: Map): this;
    clearLayers(): this;
    getLayers(): Layer[];
  }

  interface AttributionControl {
    addAttribution(text: string): this;
  }

  interface Map {
    attributionControl: AttributionControl;
    removeLayer(layer: Layer): this;
    fitBounds(
      bounds: LatLngBounds,
      options?: {
        paddingTopLeft?: [number, number];
        paddingBottomRight?: [number, number];
        maxZoom?: number;
        animate?: boolean;
      }
    ): this;
    setView(center: LatLngExpression, zoom?: number, options?: { animate?: boolean }): this;
    closePopup(): this;
    getZoom(): number;
    getSize(): Point;
    getBoundsZoom(bounds: LatLngBounds, inside?: boolean, padding?: Point): number;
    containerPointToLatLng(point: [number, number] | Point): LatLng;
    project(latlng: LatLngExpression, zoom?: number): Point;
    unproject(point: Point, zoom?: number): LatLng;
    on(event: string, fn: (e?: unknown) => void): this;
  }

  function map(id: string, options?: Record<string, unknown>): Map;
  const Popup: { prototype: { options: Record<string, unknown> } };
  function canvas(options?: { padding?: number; tolerance?: number }): Renderer;
  function tileLayer(urlTemplate: string, options?: Record<string, unknown>): TileLayer;
  function layerGroup(): LayerGroup;
  function polyline(latlngs: LatLngExpression[], options?: Record<string, unknown>): Polyline;
  function circle(latlng: LatLngExpression, options?: Record<string, unknown>): CircleMarker;
  function circleMarker(latlng: LatLngExpression, options?: Record<string, unknown>): CircleMarker;
  function marker(latlng: LatLngExpression, options?: Record<string, unknown>): Marker;
  function divIcon(options: Record<string, unknown>): unknown;
  function latLng(lat: number, lng: number): LatLng;
  function point(x: number, y: number): Point;
  function latLngBounds(
    southWestOrPoints: LatLngExpression | LatLngExpression[],
    northEast?: LatLngExpression
  ): LatLngBounds;
  namespace DomEvent {
    function stopPropagation(e: unknown): void;
  }
}

interface ToggleOption {
  value: string;
  label: string;
}

interface ToggleDef {
  id: string;
  label: string;
  kind: 'boolean' | 'choice';
  category?: 'black' | 'bonus' | 'variant' | 'return';
  default: boolean | string;
  description: string;
  options?: ToggleOption[];
}

interface RoutedStep {
  name: string;
  kind: 'piste' | 'lift' | 'lift_download' | 'shuttle';
  type: string;
  length_m: number;
  full_length_m: number;
  pct_ridden: number;
  is_partial: boolean;
  elev_start: number | null;
  elev_end: number | null;
  elev_delta: number | null;
  avg_grade_pct: number | null;
  coords: L.LatLngTuple[];
  junction_start: L.LatLngTuple | null;
  junction_end: L.LatLngTuple | null;
  videoUrl: string;
  videoTitle: string;
  autoBridged?: boolean;
}

interface IndexedRoutedStep extends RoutedStep {
  index: number;
  segmentLabel: string;
  segmentTag: string;
  descentId: number;
  estMinutes: number;
}

interface DescentGroup {
  id: number;
  fromLabel: string;
  toLabel: string;
  steps: IndexedRoutedStep[];
  stepIndices: number[];
  length_m: number;
  vertDrop: number;
  elev_start: number | null;
  elev_end: number | null;
  difficulties: string[];
  estMinutes: number;
}

interface RoutedSegment {
  label: string;
  tag: string;
  steps: RoutedStep[];
}

interface IndexedRoutedSegment {
  label: string;
  tag: string;
  steps: IndexedRoutedStep[];
  estMinutes: number;
}

interface FoodStop {
  id: string;
  name: string;
  default?: boolean;
  coord: L.LatLngTuple;
  elevation: number;
  area: string;
  vibe: string;
  price: string;
  rating?: number;
  booking: string;
  description: string;
  tip: string;
  mapsUrl: string;
}

interface DayPlan {
  id: string;
  dayNumber: number;
  title: string;
  subtitle: string;
  bestWeather: string;
  freeTime: string;
  color: string;
  tips: string[];
  toggles: ToggleDef[];
  foodStops?: FoodStop[];
  routedCombos: Record<string, string[]>;
}

interface ScenicSpot {
  id: string;
  name: string;
  category: string;
  dayIds: string[];
  coord: L.LatLngTuple;
  elevation: number;
  area: string;
  description: string;
  photoTip: string;
  mapsUrl: string;
}

interface PlanData {
  meta: Record<string, unknown>;
  days: DayPlan[];
  scenicSpots?: ScenicSpot[];
  routedSegments: Record<string, RoutedSegment>;
}

interface BackgroundPiste {
  name: string;
  diff: string;
  geom: L.LatLngTuple[];
}

interface BackgroundLift {
  name: string;
  kind: string;
  geom: L.LatLngTuple[];
}

interface GeomData {
  background: {
    pistes: BackgroundPiste[];
    lifts: BackgroundLift[];
  };
  hubs?: Record<string, { point: L.LatLngTuple }>;
}

interface HubDef {
  id: string;
  label: string;
  isBase?: boolean;
  coord: L.LatLngTuple;
}

interface AllDaysTotals {
  uniquePistes: number;
  uniqueLifts: number;
  totalPistesAllCombos: number;
  totalLiftsAllCombos: number;
  resortTotalPistes: number;
  resortNonBlackPistes: number;
  resortNonDragLifts: number;
  matchedResortPistes: number;
  matchedNonBlackPistes: number;
  matchedNonDragLifts: number;
  pisteCoveragePct: number;
  nonBlackCoveragePct: number;
  liftCoveragePct: number;
  liftRides: number;
  descentCount: number;
  pisteStepCount: number;
  skiKm: string;
  avgKmPerDay: string;
  vertDrop: number;
  avgDropPerDay: number;
  vertAscent: number;
  minElev: number | null;
  maxElev: number | null;
  diffCounts: { green: number; blue: number; red: number; black: number };
  diffKm: { green: number; blue: number; red: number; black: number };
  activeBlackOptions: number;
  activeBonusOptions: number;
}
interface DayStats {
  lifts: number;
  totalPistes: number;
  counts: { green: number; blue: number; red: number; black: number };
  skiKm: string;
  vertDrop: number;
  estActiveMin: number;
  estWithLunchMin: number;
}

type FlowItem =
  | { kind: 'step'; stepIndex: number }
  | { kind: 'descent'; descentId: number };

interface ResolvedDay {
  activeSegments: IndexedRoutedSegment[];
  inactiveSegments: RoutedSegment[];
  steps: IndexedRoutedStep[];
  descents: DescentGroup[];
  flowItems: FlowItem[];
  stats: DayStats;
}

interface ResortPiste {
  id: string;
  name: string;
  type: 'green' | 'blue' | 'red' | 'black';
  length_m: number;
  geoms: L.LatLngTuple[][];
  dayIds: string[];
}

interface AppState {
  activeView: string;
  basemap: 'ign' | 'sat' | 'topo';
  toggles: Record<string, boolean | string>;
  foodChoices: Record<string, string>;
  showBg: boolean;
  showGhosts: boolean;
  showScenic: boolean;
  showLeftPanel: boolean;
  showRightPanel: boolean;
  mobileSheet: 'peek' | 'half' | 'full';
  mobileSheetTab: 'options' | 'route';
  stepIndex: number;
  activeDescentId: number;
  stepMode: 'runs' | 'steps';
  focusedResortPisteId: string | null;
  fullPisteFilter: 'all' | 'green' | 'blue' | 'red' | 'black';
  playTimer: ReturnType<typeof setInterval> | null;
  resolvedSteps: IndexedRoutedStep[];
  resolvedDescents: DescentGroup[];
  resolvedFlow: FlowItem[];
  gpsWatchId: number | null;
  gpsCenteredOnce: boolean;
  lastGpsLatLng: L.LatLng | null;
}

interface SearchFeature {
  name: string;
  kind: 'piste' | 'lift' | 'food' | 'scenic';
  subtitle: string;
  badgeClass: string;
  badgeLabel: string;
  isDrag?: boolean;
  dayIds: string[];
  coords: L.LatLngTuple[];
  geoms?: L.LatLngTuple[][];
  resortPisteId?: string;
  foodStopId?: string;
  scenicSpotId?: string;
}

interface TignesAppNamespace {
  STORAGE_KEY: string;
  TRANSPARENT_TILE: string;
  RESORT_BOUNDS: L.LatLngBounds;
  TIGNES_CENTER: L.LatLng;
  TYPE_COLOR: Record<string, string>;
  BG_DIFF_COLOR: Record<string, string>;
  DRAG_LIFT_KINDS: Set<string>;
  HUBS: HubDef[];

  PLAN: PlanData | undefined;
  GEOM: GeomData | undefined;
  DEFAULT_TOGGLES: Record<string, boolean | string>;
  DEFAULT_FOOD_CHOICES: Record<string, string>;
  TOGGLE_DEFS: Record<string, ToggleDef>;
  state: AppState;

  map: L.Map;
  gpsLayer: L.LayerGroup;
  stepLayerIndex: Map<number, L.Polyline>;

  isMobile(): boolean;
  distMeters(a: L.LatLngTuple, b: L.LatLngTuple): number;
  normalizeText(str: string): string;
  formatDist(m: number | null | undefined): string;
  formatDuration(minutes: number | null | undefined): string;
  formatYtTime(url: string | null | undefined): string;
  escapeHtml(str: unknown): string;
  showToast(msg: string, ms?: number): void;

  loadSavedState(): void;
  applyHashState(): boolean;
  persistState(): void;
  getComboKey(day: DayPlan): string;
  getToggleStartStep(day: DayPlan, toggle: ToggleDef): { stepIndex: number; appendsAtEnd: boolean } | null;
  getSelectedFoodStop(day: DayPlan): FoodStop | null;
  selectFoodStop(dayId: string, stopId: string, focusOnMap?: boolean): void;
  getFullResortPistes(): ResortPiste[];
  matchResortPisteId(name: string, coords?: L.LatLngTuple[]): string;
  resolveDay(day: DayPlan): ResolvedDay;
  computeAllDaysTotals(): AllDaysTotals;
  shareCurrentPlan(): Promise<void>;

  initMap(): void;
  setBasemap(key: 'ign' | 'sat' | 'topo'): void;
  getFitPadding(): { paddingTopLeft: [number, number]; paddingBottomRight: [number, number] };
  syncPopupPadding(): void;
  buildBackgroundLayer(): void;
  initPoiLayers(): void;
  buildHubMarkers(): void;
  renderFoodMarkers(): void;
  focusFoodStop(stopId: string, panTo?: boolean, dayId?: string): void;
  renderScenicMarkers(): void;
  focusScenicSpot(spotId: string, panTo?: boolean): void;
  renderMap(fit?: boolean): void;
  focusStep(idx: number, panTo?: boolean, openPopupAt?: L.LatLngExpression | false, scrollIntoList?: boolean): void;
  focusDescent(descentId: number, panTo?: boolean, scrollIntoList?: boolean): void;
  focusResortPiste(pisteId: string, panTo?: boolean, openPopupAt?: L.LatLngExpression | false, scrollIntoList?: boolean): void;
  focusSearchFeature(feature: SearchFeature): void;
  highlightStepOnMap(st: IndexedRoutedStep | undefined, panTo?: boolean): void;
  highlightDescentOnMap(descent: DescentGroup | undefined, panTo?: boolean): void;
  highlightResortPisteOnMap(piste: ResortPiste | undefined, panTo?: boolean): void;
  highlightCurrentStep(panTo?: boolean, scrollIntoList?: boolean): void;
  clearMapFocus(): boolean;

  stopGps(silent?: boolean): void;
  recenterOnGps(): void;
  toggleGps(): void;

  syncToolbarStates(): void;
  syncSidebarDom(): void;
  updateStatsPill(): void;
  updatePlaybackUI(): void;
  stopPlay(): void;
  setMobileSheet(mode: 'peek' | 'half' | 'full'): void;
  openSheetTab(tab: 'options' | 'route'): void;
  initSheetDrag(): void;
  renderTabs(): void;
  buildOptionsInto(container: HTMLElement | null): void;
  renderMobileSheetBody(): void;
  renderPanels(): void;
  selectView(viewId: string): void;
  initSearch(): void;
  closeSearch(): void;
  precacheOfflineTiles(btn: HTMLButtonElement): Promise<void>;
}

interface Window {
  TIGNES_PLAN?: PlanData;
  TIGNES_GEOM?: GeomData;
  TignesApp: TignesAppNamespace;
}
