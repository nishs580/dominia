// lib/health/index.ios.js
// iOS implementation of the health-data facade: HealthKit, translated into
// react-native-health-connect's call and result shapes. Callers
// (lib/activity.js, ActivityScreen, ProfileScreen, ActiveClaimScreen) are
// written against Health Connect and run unchanged on iOS; Android imports
// index.android.js and never loads this file.
//
// Rules this file enforces:
// - Never query a type whose read authorization hasn't been requested yet —
//   HealthKit crashes the app. Ungated calls return the same empty shapes the
//   Phase 1 stubs did.
// - "Granted" means HealthKit says the read sheet no longer needs showing
//   (AuthorizationRequestStatus.unnecessary). Apple never reveals read
//   denial; denied and "no data" are indistinguishable, so the UI must not
//   claim to know why steps are zero.
// - Totals come from cumulative statistics, which HealthKit de-duplicates
//   across sources (iPhone + Watch). Never sum raw samples.
// - ACTIVE energy only, never basal (basal burn would auto-complete
//   challenge tiers).
// - Every call resolves; nothing throws to the caller.
//
// CommonJS like every Jest-covered lib module (the Jest config is plain node,
// no Babel transform); Metro's import interop handles the named imports.

const HealthKit = require('@kingstinct/react-native-healthkit');

// Same values as react-native-health-connect's constants — callers compare
// against these members, so the numbers must match the Android lib.
const SdkAvailabilityStatus = {
  SDK_UNAVAILABLE: 1,
  SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
  SDK_AVAILABLE: 3,
};

// HealthKit's AuthorizationRequestStatus.unnecessary (numeric enum in 16.x).
const REQUEST_STATUS_UNNECESSARY = HealthKit.AuthorizationRequestStatus?.unnecessary ?? 2;

// Health Connect recordType → HealthKit quantity type, unit, and the HC
// aggregate result shape the callers read.
const METRICS = {
  Steps: {
    id: 'HKQuantityTypeIdentifierStepCount',
    unit: 'count',
    toResult: (q) => ({ COUNT_TOTAL: q }),
  },
  ActiveCaloriesBurned: {
    id: 'HKQuantityTypeIdentifierActiveEnergyBurned',
    unit: 'kcal',
    toResult: (q) => ({ ACTIVE_CALORIES_TOTAL: { inKilocalories: q } }),
  },
  Distance: {
    id: 'HKQuantityTypeIdentifierDistanceWalkingRunning',
    unit: 'm',
    toResult: (q) => ({ DISTANCE: { inMeters: q } }),
  },
};

// Order matters: getGrantedPermissions returns descriptors in this order,
// which matches lib/healthConnect.js ACTIVITY_READ_PERMS.
const RECORD_TYPES = ['Steps', 'ActiveCaloriesBurned', 'Distance'];

const SLICER_UNITS = { MINUTES: 'minute', HOURS: 'hour', DAYS: 'day' };

function isAvailable() {
  try {
    return HealthKit.isHealthDataAvailable() === true;
  } catch (_) {
    return false;
  }
}

async function isReadRequested(recordType) {
  const metric = METRICS[recordType];
  if (!metric) return false;
  try {
    const status = await HealthKit.getRequestStatusForAuthorization({ toRead: [metric.id] });
    return status === REQUEST_STATUS_UNNECESSARY;
  } catch (_) {
    return false;
  }
}

// Resolves the metric for a recordType only when it is safe to query.
async function queryableMetric(recordType) {
  const metric = METRICS[recordType];
  if (!metric || !isAvailable()) return null;
  return (await isReadRequested(recordType)) ? metric : null;
}

function parseRange(timeRangeFilter) {
  const startMs = Date.parse(timeRangeFilter?.startTime);
  const endMs = Date.parse(timeRangeFilter?.endTime);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  return { startMs, endMs, start: new Date(startMs), end: new Date(endMs) };
}

function statisticsOptions(metric, range) {
  return { unit: metric.unit, filter: { date: { startDate: range.start, endDate: range.end } } };
}

function sumOf(response) {
  const q = Number(response?.sumQuantity?.quantity);
  return Number.isFinite(q) ? q : 0;
}

function toMs(d) {
  const ms = d instanceof Date ? d.getTime() : Date.parse(d);
  return Number.isFinite(ms) ? ms : null;
}

async function initialize() {
  return isAvailable();
}

async function getSdkStatus() {
  return isAvailable() ? SdkAvailabilityStatus.SDK_AVAILABLE : SdkAvailabilityStatus.SDK_UNAVAILABLE;
}

async function getGrantedPermissions() {
  if (!isAvailable()) return [];
  const requested = await Promise.all(RECORD_TYPES.map(isReadRequested));
  return RECORD_TYPES.filter((_, i) => requested[i]).map((recordType) => ({
    accessType: 'read',
    recordType,
  }));
}

async function requestPermission(permissions) {
  if (!isAvailable()) return [];
  const toRead = [];
  for (const p of permissions ?? []) {
    const metric = METRICS[p?.recordType];
    if (p?.accessType === 'read' && metric && !toRead.includes(metric.id)) toRead.push(metric.id);
  }
  if (toRead.length > 0) {
    try {
      // Read only: no toShare, so no write prompt and no write entitlement use.
      await HealthKit.requestAuthorization({ toRead });
    } catch (e) {
      console.warn('[health.ios] requestAuthorization failed:', e?.message ?? e);
    }
  }
  return getGrantedPermissions();
}

async function aggregateGroupByDuration(request) {
  const range = parseRange(request?.timeRangeFilter);
  const unit = SLICER_UNITS[request?.timeRangeSlicer?.duration];
  const length = Number(request?.timeRangeSlicer?.length);
  if (!range || !unit || !Number.isFinite(length) || length <= 0) return [];

  const metric = await queryableMetric(request?.recordType);
  if (!metric) return [];

  let buckets;
  try {
    buckets = await HealthKit.queryStatisticsCollectionForQuantity(
      metric.id,
      ['cumulativeSum'],
      range.start,
      { [unit]: length },
      statisticsOptions(metric, range),
    );
  } catch (e) {
    console.warn('[health.ios] collection query failed:', e?.message ?? e);
    return [];
  }

  const out = [];
  for (const b of buckets ?? []) {
    const startMs = toMs(b?.startDate);
    const rawEndMs = toMs(b?.endDate);
    if (startMs == null || rawEndMs == null) continue;
    // Health Connect semantics: slices cover [start, end) of the request; the
    // last slice is truncated at the range end. Producer ranges are
    // minute-aligned, so its minute windows (and source_ids) stay stable.
    if (startMs < range.startMs || startMs >= range.endMs) continue;
    const endMs = Math.min(rawEndMs, range.endMs);
    out.push({
      startTime: new Date(startMs).toISOString(),
      endTime: new Date(endMs).toISOString(),
      result: metric.toResult(sumOf(b)),
    });
  }
  return out;
}

async function aggregateRecord(request) {
  const range = parseRange(request?.timeRangeFilter);
  if (!range) return {};
  const metric = await queryableMetric(request?.recordType);
  if (!metric) return {};
  try {
    const response = await HealthKit.queryStatisticsForQuantity(
      metric.id,
      ['cumulativeSum'],
      statisticsOptions(metric, range),
    );
    return metric.toResult(sumOf(response));
  } catch (e) {
    console.warn('[health.ios] statistics query failed:', e?.message ?? e);
    return {};
  }
}

// Only Steps is read as records (ActiveClaimScreen's baseline). Returns one
// synthesized record carrying the de-duplicated total: summing raw HealthKit
// samples would double-count iPhone + Watch.
async function readRecords(recordType, options) {
  if (recordType !== 'Steps') return { records: [] };
  const range = parseRange(options?.timeRangeFilter);
  if (!range) return { records: [] };
  const result = await aggregateRecord({ recordType, timeRangeFilter: options.timeRangeFilter });
  if (typeof result.COUNT_TOTAL !== 'number') return { records: [] };
  return {
    records: [
      {
        count: result.COUNT_TOTAL,
        startTime: range.start.toISOString(),
        endTime: range.end.toISOString(),
      },
    ],
  };
}

// No caller uses period aggregation (the weekly chart uses day slices).
async function aggregateGroupByPeriod() {
  return [];
}

// iOS has no deep link into Health → Data Access; the app's Settings page is
// the closest useful destination for the callers' "open settings" fallbacks.
function openHealthConnectSettings() {
  try {
    const { Linking } = require('react-native');
    const p = Linking.openSettings();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) {
    // Nothing else to offer.
  }
}

module.exports = {
  SdkAvailabilityStatus,
  initialize,
  getSdkStatus,
  getGrantedPermissions,
  requestPermission,
  readRecords,
  aggregateRecord,
  aggregateGroupByDuration,
  aggregateGroupByPeriod,
  openHealthConnectSettings,
};
