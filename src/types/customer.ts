export type FieldKey =
  | 'cid'
  | 'name'
  | 'phone'
  | 'address'
  | 'branch'
  | 'area'
  | 'cat'
  | 'olt'
  | 'odfName'
  | 'odfColorCode'
  | 'sw'
  | 'dsPort'
  | 'lastDsBoxGps'
  | 'ip'
  | 'vlanId'
  | 'onuSn'
  | 'type'
  | 'status'
  | 'plan'
  | 'gps'
  | 'lat'
  | 'lng';

export type ColumnMapping = Partial<Record<FieldKey, string>>;

export type RawRecord = Record<string, unknown> & {
  __sheet?: string;
};

export interface StoredCustomer {
  id: string;
  cid: string;
  name: string;
  phone: string;
  address: string;
  branch: string;
  area: string;
  olt: string;
  odfName?: string;
  odfColorCode?: string;
  sw: string;
  dsPort?: string;
  lastDsBoxGps?: string;
  ip?: string;
  vlanId?: string;
  onuSn?: string;
  cat: string;
  type: string;
  status: string;
  plan: string;
  lat: number | null;
  lng: number | null;
  createdAt?: string;
  migratedFrom?: string;
  migratedAt?: string;
  extra?: Record<string, string>;
}

export interface CustomerRow {
  uid: string;
  source: 'preview' | 'manual' | 'imported';
  sourceIndex: number;
  docId?: string;
  raw: RawRecord;
  cid: string;
  olt: string;
  odfName: string;
  odfColorCode: string;
  sw: string;
  dsPort: string;
  lastDsBoxGps: string;
  ip: string;
  vlanId: string;
  onuSn: string;
  cat: string;
  name: string;
  phone: string;
  address: string;
  branch: string;
  area: string;
  type: string;
  status: string;
  plan: string;
  lat: number | null;
  lng: number | null;
  migratedFrom?: string;
  migratedAt?: string;
}

export interface FilterState {
  q: string;
  status: string;
  type: string;
  area: string;
  branch: string;
  olt: string;
  sw: string;
  cat: string;
  migration: '' | 'eligible' | 'migrated';
}

export type SortKey =
  | 'cid'
  | 'name'
  | 'phone'
  | 'branch'
  | 'area'
  | 'cat'
  | 'olt'
  | 'odfName'
  | 'odfColorCode'
  | 'sw'
  | 'dsPort'
  | 'lastDsBoxGps'
  | 'ip'
  | 'vlanId'
  | 'onuSn'
  | 'type'
  | 'status'
  | 'plan'
  | 'lat';

export interface SortState {
  key: SortKey;
  desc: boolean;
}

export interface CustomerFormData {
  cid: string;
  name: string;
  phone: string;
  address: string;
  branch: string;
  area: string;
  olt: string;
  odfName: string;
  odfColorCode: string;
  sw: string;
  dsPort: string;
  lastDsBoxGps: string;
  ip: string;
  vlanId: string;
  onuSn: string;
  cat: string;
  type: string;
  status: string;
  plan: string;
  lat: number | null;
  lng: number | null;
}

export const FIELDS: ReadonlyArray<readonly [FieldKey, string]> = [
  ['cid', 'Customer ID'],
  ['name', 'Customer name'],
  ['phone', 'Phone'],
  ['address', 'Address'],
  ['branch', 'Branch (customer touch branch)'],
  ['area', 'Area / zone'],
  ['cat', 'Category'],
  ['olt', 'OLT'],
  ['odfName', 'ODF Name'],
  ['odfColorCode', 'ODF Color Code'],
  ['sw', 'Switch'],
  ['dsPort', 'DS Port'],
  ['lastDsBoxGps', 'Last DS Box GPS'],
  ['ip', 'IP Address'],
  ['vlanId', 'VLAN ID'],
  ['onuSn', 'ONU SN'],
  ['type', 'Service type (Fiber / FTTH)'],
  ['status', 'Status'],
  ['plan', 'Plan / speed'],
  ['gps', 'GPS (one column)'],
  ['lat', 'Latitude'],
  ['lng', 'Longitude'],
];

export const RULES: Record<FieldKey, RegExp[]> = {
  lat: [/latitude|^lat$|\blat\b/i],
  lng: [/longitude|^lng$|^lon$|^long$|\blng\b|\blon\b/i],
  lastDsBoxGps: [/last.?ds.?box.?gps|ds.?box.?gps|box.?gps|splitter.?gps|last.?ds.?box/i],
  gps: [/gps|coord|geo|location|map/i],
  cat: [/categor|segment|customer.?type|customer.?class|\bcat\b/i],
  odfColorCode: [/odf.?(color|colour|core|tube|code|no|num)|color.?code|core.?(no|num|color)/i],
  odfName: [/odf.?(name|id|no|num)?|\bodf\b/i],
  olt: [/\bolt\b|olt.?(name|id|ip)/i],
  sw: [/switch|\bsw\b|sw.?name/i],
  dsPort: [/ds.?port|dist.?port|pon.?port|\bport\b/i],
  ip: [/\bip\b|ip.?addr|static.?ip|wan.?ip|pppoe.?ip/i],
  vlanId: [/vlan.?id|\bvlan\b|s.?vlan|c.?vlan/i],
  onuSn: [/onu.?sn|onu.?serial|ont.?sn|ont.?serial|serial.?(no|num|number)|^sn$/i],
  cid: [/customer.?(id|no|code|number)|cust.?id|subscriber.?id|account|acc.?no|user.?id|^id$|\bid\b/i],
  phone: [/phone|mobile|contact|mob\b|tel/i],
  name: [/name|नाम/i, /customer|subscriber|client/i],
  status: [/status|state|active/i],
  type: [/type|service|technology|media|ftth|fiber|fibre/i],
  plan: [/plan|package|speed|bandwidth|mbps|pkg/i],
  branch: [/branch|touch|office|region/i],
  area: [/area|zone|district|municipal|city|town|ward|pop\b|node/i],
  address: [/address|tole|street|location|ठेगाना/i],
};

export const DETECT_ORDER: FieldKey[] = [
  'lat',
  'lng',
  'lastDsBoxGps',
  'gps',
  'cid',
  'odfColorCode',
  'odfName',
  'olt',
  'sw',
  'dsPort',
  'ip',
  'vlanId',
  'onuSn',
  'cat',
  'phone',
  'name',
  'status',
  'type',
  'plan',
  'branch',
  'area',
  'address',
];

export const KNOWN_BRANCHES = [
  'BHAIRAHAWA',
  'BUTWAL',
  'PALPA',
  'FARSTIKAR',
  'MANIGRAM',
  'SANDIKHARKA',
  'KHAIRENI',
  'BARDAGHAT',
  'REGION6-NBU2',
  'KAWASOTI',
  'CHITWAN',
  'TANDI',
  'PARSA',
  'TAMGHAS',
  'REGION6-NBU3',
  'REGION6-NBU1',
  'MANAHARI',
  'CHANDRAUTA',
  'HETAUDA',
  'KAPILVASTU',
  'MURGIYA',
];

export const DEFAULT_CATEGORIES = [
  'Internet',
  'Data',
  'Data Internet',
];

export const ODF_COLOR_CODE_SUGGESTIONS = [
  '1 - Blue Tip - Blue',
  '2 - Blue Tip - Orange',
  '3 - Blue Tip - Green',
  '4 - Blue Tip - Brown',
  '5 - Blue Tip - Slate',
  '6 - Blue Tip - White',
  '7 - Blue Tip - Red',
  '8 - Blue Tip - Black',
  '9 - Blue Tip - Yellow',
  '10 - Blue Tip - Violet',
  '11 - Blue Tip - Rose',
  '12 - Blue Tip - Aqua',
  '13 - Orange Tip - Blue',
  '14 - Orange Tip - Orange',
  '15 - Orange Tip - Green',
  '16 - Orange Tip - Brown',
  '17 - Orange Tip - Slate',
  '18 - Orange Tip - White',
  '19 - Orange Tip - Red',
  '20 - Orange Tip - Black',
  '21 - Orange Tip - Yellow',
  '22 - Orange Tip - Violet',
  '23 - Orange Tip - Rose',
  '24 - Orange Tip - Aqua',
];

export const EMPTY_FILTERS: FilterState = {
  q: '',
  status: '',
  type: '',
  area: '',
  branch: '',
  olt: '',
  sw: '',
  cat: '',
  migration: '',
};
