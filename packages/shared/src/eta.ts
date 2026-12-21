const EARTH_RADIUS_KM = 6371;
const ROAD_DETOUR_FACTOR = 1.3;
const AVG_CITY_SPEED_KMH = 22;
const MIN_TRAVEL_MINUTES = 5;

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
}

export function computeTravelMinutes(distanceKm: number): number {
  const roadKm = distanceKm * ROAD_DETOUR_FACTOR;
  return Math.max(MIN_TRAVEL_MINUTES, Math.ceil((roadKm / AVG_CITY_SPEED_KMH) * 60));
}

export function computeEta(
  userLat: number,
  userLng: number,
  restaurantLat: number,
  restaurantLng: number,
  prepMinutes: number,
): { distance_km: number; travel_minutes: number; eta_minutes: number; is_deliverable: boolean } {
  const distanceKm = haversineKm(userLat, userLng, restaurantLat, restaurantLng);
  const travelMinutes = computeTravelMinutes(distanceKm);
  return {
    distance_km: distanceKm,
    travel_minutes: travelMinutes,
    eta_minutes: prepMinutes + travelMinutes,
    is_deliverable: distanceKm <= 35,
  };
}

function getMinutesInKolkata(now: Date): number {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(now);
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/**
 * Checks whether `now` falls within an `open_hours` window like "10:00-23:00" or overnight "18:00-02:00".
 */
export function isWithinOpenHours(openHours: string, now: Date = new Date()): boolean {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(openHours.trim());
  if (!match) return true;
  const startMins = Number(match[1]) * 60 + Number(match[2]);
  const endMins = Number(match[3]) * 60 + Number(match[4]);
  const nowMins = getMinutesInKolkata(now);

  if (startMins === endMins) return true;
  if (endMins > startMins) {
    return nowMins >= startMins && nowMins < endMins;
  }
  // Overnight window (e.g., 18:00-02:00)
  return nowMins >= startMins || nowMins < endMins;
}

export function isRestaurantCurrentlyOpen(
  isOpenFlag: boolean,
  openHours: string,
  enforceOpenHours: boolean,
  now: Date = new Date(),
): boolean {
  if (!isOpenFlag) return false;
  if (!enforceOpenHours) return true;
  return isWithinOpenHours(openHours, now);
}
