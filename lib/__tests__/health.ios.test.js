/**
 * lib/__tests__/health.ios.test.js
 *
 * iOS health facade: HealthKit translated into react-native-health-connect's
 * shapes, so lib/activity.js, ActivityScreen, ProfileScreen and
 * ActiveClaimScreen run unchanged on iOS. These tests pin the exact result
 * shapes those callers read (activity.helpers mergeMetricBuckets, grant checks
 * in lib/healthConnect.js) against a mocked HealthKit module.
 *
 * Imported by explicit path: the Jest config is plain node (no jest-expo
 * platform resolution), and index.android.js can't load here anyway — it
 * imports the native module. lib/healthConnect.js is ESM and can't be required
 * from this suite either, so the grant descriptors are asserted inline.
 */

// HealthKit's AuthorizationRequestStatus enum (numeric in 16.x).
const mockStatus = { unknown: 0, shouldRequest: 1, unnecessary: 2 };

const mockHK = {
  AuthorizationRequestStatus: mockStatus,
  isHealthDataAvailable: jest.fn(),
  getRequestStatusForAuthorization: jest.fn(),
  requestAuthorization: jest.fn(),
  queryStatisticsForQuantity: jest.fn(),
  queryStatisticsCollectionForQuantity: jest.fn(),
};

const mockLinking = { openSettings: jest.fn() };

jest.mock('@kingstinct/react-native-healthkit', () => mockHK);
jest.mock('react-native', () => ({ Linking: mockLinking }), { virtual: true });

const { mergeMetricBuckets } = require('../activity.helpers');
const ios = require('../health/index.ios');

const STEPS_ID = 'HKQuantityTypeIdentifierStepCount';
const DISTANCE_ID = 'HKQuantityTypeIdentifierDistanceWalkingRunning';
const ENERGY_ID = 'HKQuantityTypeIdentifierActiveEnergyBurned';

const ACTIVITY_READ_PERMS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'Distance' },
];

const START = '2026-11-15T09:00:00.000Z';
const END = '2026-11-15T09:03:00.000Z';
const range = { operator: 'between', startTime: START, endTime: END };

function minuteBucket(startIso, quantity, unit = 'count') {
  const startDate = new Date(startIso);
  const endDate = new Date(startDate.getTime() + 60_000);
  return {
    startDate,
    endDate,
    sumQuantity: quantity == null ? undefined : { unit, quantity },
    sources: [],
  };
}

// Request status per read type; types not listed are `shouldRequest`.
function grantTypes(...ids) {
  mockHK.getRequestStatusForAuthorization.mockImplementation(async ({ toRead }) =>
    toRead.every((id) => ids.includes(id)) ? mockStatus.unnecessary : mockStatus.shouldRequest,
  );
}

function grantAll() {
  grantTypes(STEPS_ID, DISTANCE_ID, ENERGY_ID);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockHK.isHealthDataAvailable.mockReturnValue(true);
  mockHK.requestAuthorization.mockResolvedValue(true);
  mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([]);
  mockHK.queryStatisticsForQuantity.mockResolvedValue({ sources: [] });
  grantAll();
});

function expectNoQueries() {
  expect(mockHK.queryStatisticsCollectionForQuantity).not.toHaveBeenCalled();
  expect(mockHK.queryStatisticsForQuantity).not.toHaveBeenCalled();
}

describe('availability', () => {
  test('SdkAvailabilityStatus values match react-native-health-connect', () => {
    expect(ios.SdkAvailabilityStatus).toEqual({
      SDK_UNAVAILABLE: 1,
      SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
      SDK_AVAILABLE: 3,
    });
  });

  test('available HealthKit → SDK_AVAILABLE and initialize true', async () => {
    await expect(ios.getSdkStatus()).resolves.toBe(ios.SdkAvailabilityStatus.SDK_AVAILABLE);
    await expect(ios.initialize()).resolves.toBe(true);
  });

  test('unavailable HealthKit → SDK_UNAVAILABLE and initialize false', async () => {
    mockHK.isHealthDataAvailable.mockReturnValue(false);
    await expect(ios.getSdkStatus()).resolves.toBe(ios.SdkAvailabilityStatus.SDK_UNAVAILABLE);
    await expect(ios.initialize()).resolves.toBe(false);
  });

  test('a throwing availability check reads as unavailable', async () => {
    mockHK.isHealthDataAvailable.mockImplementation(() => {
      throw new Error('boom');
    });
    await expect(ios.getSdkStatus()).resolves.toBe(ios.SdkAvailabilityStatus.SDK_UNAVAILABLE);
    await expect(ios.initialize()).resolves.toBe(false);
  });
});

describe('permissions', () => {
  test('all types requested → the three foreground read descriptors', async () => {
    const granted = await ios.getGrantedPermissions();
    expect(granted).toEqual(ACTIVITY_READ_PERMS);
    for (const p of granted) {
      // lib/healthConnect.js treats these flags as background grants.
      expect(p.background).toBeUndefined();
      expect(p.backgroundRead).toBeUndefined();
      expect(p.isBackground).toBeUndefined();
    }
  });

  test('nothing requested yet → empty grant list', async () => {
    grantTypes();
    await expect(ios.getGrantedPermissions()).resolves.toEqual([]);
  });

  test('unknown status → not granted', async () => {
    mockHK.getRequestStatusForAuthorization.mockResolvedValue(mockStatus.unknown);
    await expect(ios.getGrantedPermissions()).resolves.toEqual([]);
  });

  test('grants are per type: only Steps requested → only Steps descriptor', async () => {
    grantTypes(STEPS_ID);
    await expect(ios.getGrantedPermissions()).resolves.toEqual([
      { accessType: 'read', recordType: 'Steps' },
    ]);
  });

  test('HealthKit unavailable → empty grant list without asking HealthKit', async () => {
    mockHK.isHealthDataAvailable.mockReturnValue(false);
    await expect(ios.getGrantedPermissions()).resolves.toEqual([]);
    expect(mockHK.getRequestStatusForAuthorization).not.toHaveBeenCalled();
  });

  test('status check throwing → empty grant list', async () => {
    mockHK.getRequestStatusForAuthorization.mockRejectedValue(new Error('boom'));
    await expect(ios.getGrantedPermissions()).resolves.toEqual([]);
  });

  test('requestPermission asks read-only for the mapped types, then returns grants', async () => {
    grantTypes();
    mockHK.requestAuthorization.mockImplementation(async () => {
      grantAll();
      return true;
    });
    const granted = await ios.requestPermission(ACTIVITY_READ_PERMS);
    expect(mockHK.requestAuthorization).toHaveBeenCalledTimes(1);
    const arg = mockHK.requestAuthorization.mock.calls[0][0];
    expect(arg.toRead).toEqual([STEPS_ID, ENERGY_ID, DISTANCE_ID]);
    expect(arg.toShare).toBeUndefined();
    expect(granted).toEqual(ACTIVITY_READ_PERMS);
  });

  test('requestPermission ignores write and unmapped permissions', async () => {
    await ios.requestPermission([
      { accessType: 'write', recordType: 'Steps' },
      { accessType: 'read', recordType: 'HeartRate' },
      { accessType: 'read', recordType: 'Steps' },
    ]);
    expect(mockHK.requestAuthorization.mock.calls[0][0].toRead).toEqual([STEPS_ID]);
  });

  test('requestPermission with nothing mappable does not open the sheet', async () => {
    await ios.requestPermission([{ accessType: 'read', recordType: 'HeartRate' }]);
    expect(mockHK.requestAuthorization).not.toHaveBeenCalled();
  });

  test('requestPermission rejecting → resolves the current grant list', async () => {
    grantTypes(STEPS_ID);
    mockHK.requestAuthorization.mockRejectedValue(new Error('denied'));
    await expect(ios.requestPermission(ACTIVITY_READ_PERMS)).resolves.toEqual([
      { accessType: 'read', recordType: 'Steps' },
    ]);
  });
});

describe('aggregateGroupByDuration (minute + day buckets)', () => {
  test('Steps minute buckets → HC shape that mergeMetricBuckets consumes', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      minuteBucket('2026-11-15T09:00:00.000Z', 42),
      minuteBucket('2026-11-15T09:01:00.000Z', 17),
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });

    expect(buckets).toEqual([
      {
        startTime: '2026-11-15T09:00:00.000Z',
        endTime: '2026-11-15T09:01:00.000Z',
        result: { COUNT_TOTAL: 42 },
      },
      {
        startTime: '2026-11-15T09:01:00.000Z',
        endTime: '2026-11-15T09:02:00.000Z',
        result: { COUNT_TOTAL: 17 },
      },
    ]);

    const [id, stats, anchor, interval, options] =
      mockHK.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect(id).toBe(STEPS_ID);
    expect(stats).toEqual(['cumulativeSum']);
    expect(anchor).toEqual(new Date(START));
    expect(interval).toEqual({ minute: 1 });
    expect(options.unit).toBe('count');
    expect(options.filter.date.startDate).toEqual(new Date(START));
    expect(options.filter.date.endDate).toEqual(new Date(END));

    const merged = mergeMetricBuckets(buckets, [], []);
    expect(merged.map((r) => r.steps)).toEqual([42, 17]);
    expect(merged[0].windowStartMs).toBe(Date.parse('2026-11-15T09:00:00.000Z'));
    expect(merged[0].windowEndMs).toBe(Date.parse('2026-11-15T09:01:00.000Z'));
  });

  test('ActiveCaloriesBurned → active energy in kcal', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      minuteBucket('2026-11-15T09:00:00.000Z', 4.5, 'kcal'),
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'ActiveCaloriesBurned',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    const [id, , , , options] = mockHK.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect(id).toBe(ENERGY_ID);
    expect(options.unit).toBe('kcal');
    expect(buckets[0].result).toEqual({ ACTIVE_CALORIES_TOTAL: { inKilocalories: 4.5 } });
    expect(mergeMetricBuckets([], buckets, [])[0].kcalRaw).toBe(4.5);
  });

  test('Distance → walking + running metres', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      minuteBucket('2026-11-15T09:00:00.000Z', 80, 'm'),
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Distance',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    const [id, , , , options] = mockHK.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect(id).toBe(DISTANCE_ID);
    expect(options.unit).toBe('m');
    expect(buckets[0].result).toEqual({ DISTANCE: { inMeters: 80 } });
    expect(mergeMetricBuckets([], [], buckets)[0].sensorDistanceM).toBe(80);
  });

  test('day slicer requests a day interval anchored at the range start', async () => {
    const weekStart = '2026-11-09T00:00:00.000Z';
    await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: { operator: 'between', startTime: weekStart, endTime: END },
      timeRangeSlicer: { duration: 'DAYS', length: 1 },
    });
    const [, , anchor, interval] = mockHK.queryStatisticsCollectionForQuantity.mock.calls[0];
    expect(anchor).toEqual(new Date(weekStart));
    expect(interval).toEqual({ day: 1 });
  });

  test('a bucket with no sumQuantity reads as 0', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      minuteBucket('2026-11-15T09:00:00.000Z', undefined),
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    expect(buckets[0].result).toEqual({ COUNT_TOTAL: 0 });
  });

  test('buckets outside the range are dropped; the last bucket is clipped to the range end', async () => {
    const dayStart = '2026-11-15T00:00:00.000Z';
    const now = '2026-11-15T09:30:00.000Z';
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      // Before the range.
      { startDate: new Date('2026-11-14T00:00:00.000Z'), endDate: new Date(dayStart), sumQuantity: { unit: 'count', quantity: 9 }, sources: [] },
      // Today: runs past "now".
      { startDate: new Date(dayStart), endDate: new Date('2026-11-16T00:00:00.000Z'), sumQuantity: { unit: 'count', quantity: 1200 }, sources: [] },
      // After the range.
      { startDate: new Date('2026-11-16T00:00:00.000Z'), endDate: new Date('2026-11-17T00:00:00.000Z'), sumQuantity: { unit: 'count', quantity: 5 }, sources: [] },
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: { operator: 'between', startTime: dayStart, endTime: now },
      timeRangeSlicer: { duration: 'DAYS', length: 1 },
    });
    expect(buckets).toEqual([
      { startTime: dayStart, endTime: now, result: { COUNT_TOTAL: 1200 } },
    ]);
  });

  test('buckets missing dates are skipped', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockResolvedValue([
      { sumQuantity: { unit: 'count', quantity: 3 }, sources: [] },
    ]);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    expect(buckets).toEqual([]);
  });

  test('type not yet requested → [] without querying (querying would crash)', async () => {
    grantTypes(DISTANCE_ID, ENERGY_ID);
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'Steps',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    expect(buckets).toEqual([]);
    expectNoQueries();
  });

  test('unmapped record type → [] without querying', async () => {
    const buckets = await ios.aggregateGroupByDuration({
      recordType: 'HeartRate',
      timeRangeFilter: range,
      timeRangeSlicer: { duration: 'MINUTES', length: 1 },
    });
    expect(buckets).toEqual([]);
    expectNoQueries();
  });

  test('unsupported slicer or bad range → [] without querying', async () => {
    await expect(
      ios.aggregateGroupByDuration({
        recordType: 'Steps',
        timeRangeFilter: range,
        timeRangeSlicer: { duration: 'WEEKS', length: 1 },
      }),
    ).resolves.toEqual([]);
    await expect(
      ios.aggregateGroupByDuration({
        recordType: 'Steps',
        timeRangeFilter: { operator: 'between', startTime: 'nope', endTime: END },
        timeRangeSlicer: { duration: 'MINUTES', length: 1 },
      }),
    ).resolves.toEqual([]);
    await expect(ios.aggregateGroupByDuration({})).resolves.toEqual([]);
    expectNoQueries();
  });

  test('HealthKit query rejecting → [] (no throw)', async () => {
    mockHK.queryStatisticsCollectionForQuantity.mockRejectedValue(new Error('boom'));
    await expect(
      ios.aggregateGroupByDuration({
        recordType: 'Steps',
        timeRangeFilter: range,
        timeRangeSlicer: { duration: 'MINUTES', length: 1 },
      }),
    ).resolves.toEqual([]);
  });

  test('HealthKit unavailable → [] without querying', async () => {
    mockHK.isHealthDataAvailable.mockReturnValue(false);
    await expect(
      ios.aggregateGroupByDuration({
        recordType: 'Steps',
        timeRangeFilter: range,
        timeRangeSlicer: { duration: 'MINUTES', length: 1 },
      }),
    ).resolves.toEqual([]);
    expectNoQueries();
  });
});

describe('aggregateRecord (single de-duplicated total)', () => {
  test.each([
    ['Steps', STEPS_ID, 'count', 2000, { COUNT_TOTAL: 2000 }],
    ['Distance', DISTANCE_ID, 'm', 1500, { DISTANCE: { inMeters: 1500 } }],
    ['ActiveCaloriesBurned', ENERGY_ID, 'kcal', 120, { ACTIVE_CALORIES_TOTAL: { inKilocalories: 120 } }],
  ])('%s → HC aggregate shape', async (recordType, id, unit, quantity, expected) => {
    mockHK.queryStatisticsForQuantity.mockResolvedValue({ sumQuantity: { unit, quantity }, sources: [] });
    await expect(ios.aggregateRecord({ recordType, timeRangeFilter: range })).resolves.toEqual(expected);
    const [calledId, stats, options] = mockHK.queryStatisticsForQuantity.mock.calls[0];
    expect(calledId).toBe(id);
    expect(stats).toEqual(['cumulativeSum']);
    expect(options.unit).toBe(unit);
    expect(options.filter.date).toEqual({ startDate: new Date(START), endDate: new Date(END) });
  });

  test('no data → 0, not undefined', async () => {
    await expect(ios.aggregateRecord({ recordType: 'Steps', timeRangeFilter: range })).resolves.toEqual({
      COUNT_TOTAL: 0,
    });
  });

  test('not requested, unmapped or failing → {} (null-safe field access)', async () => {
    grantTypes();
    await expect(ios.aggregateRecord({ recordType: 'Steps', timeRangeFilter: range })).resolves.toEqual({});
    grantAll();
    await expect(ios.aggregateRecord({ recordType: 'HeartRate', timeRangeFilter: range })).resolves.toEqual({});
    mockHK.queryStatisticsForQuantity.mockRejectedValue(new Error('boom'));
    const result = await ios.aggregateRecord({ recordType: 'Steps', timeRangeFilter: range });
    expect(result).toEqual({});
    expect(Number(result?.COUNT_TOTAL) || 0).toBe(0);
  });
});

describe('readRecords', () => {
  test("Steps → one synthesized record carrying the de-duplicated total", async () => {
    mockHK.queryStatisticsForQuantity.mockResolvedValue({ sumQuantity: { unit: 'count', quantity: 734 }, sources: [] });
    const result = await ios.readRecords('Steps', { timeRangeFilter: range });
    expect(result).toEqual({ records: [{ count: 734, startTime: START, endTime: END }] });
    // ActiveClaimScreen readTodaySteps sums `count` across records.
    expect(result.records.reduce((s, r) => s + (r?.count ?? 0), 0)).toBe(734);
  });

  test('non-Steps, not requested, or failing → { records: [] }', async () => {
    await expect(ios.readRecords('Distance', { timeRangeFilter: range })).resolves.toEqual({ records: [] });
    grantTypes();
    await expect(ios.readRecords('Steps', { timeRangeFilter: range })).resolves.toEqual({ records: [] });
    grantAll();
    mockHK.queryStatisticsForQuantity.mockRejectedValue(new Error('boom'));
    await expect(ios.readRecords('Steps', { timeRangeFilter: range })).resolves.toEqual({ records: [] });
  });
});

describe('unchanged stubs and settings', () => {
  test('aggregateGroupByPeriod stays an empty stub', async () => {
    await expect(ios.aggregateGroupByPeriod({})).resolves.toEqual([]);
  });

  test('openHealthConnectSettings opens the app Settings page', () => {
    ios.openHealthConnectSettings();
    expect(mockLinking.openSettings).toHaveBeenCalledTimes(1);
  });

  test('openHealthConnectSettings never throws', () => {
    mockLinking.openSettings.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => ios.openHealthConnectSettings()).not.toThrow();
  });
});
