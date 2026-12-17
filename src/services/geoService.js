import { DEFAULT_DELIVERY_CONFIG, KALKINI_AREAS } from './menuService.js';

export function getDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function recalculateGpsKm(gps, config = DEFAULT_DELIVERY_CONFIG) {
  if (!gps || typeof gps.lat !== 'number' || typeof gps.lng !== 'number') return null;
  const cfg = { ...DEFAULT_DELIVERY_CONFIG, ...config };
  const km = getDistanceKm(gps.lat, gps.lng, Number(cfg.originLat), Number(cfg.originLng));
  return {
    lat: gps.lat,
    lng: gps.lng,
    km: Number(km.toFixed(2))
  };
}

export function calculateDelivery(state, config = DEFAULT_DELIVERY_CONFIG) {
  const cfg = { ...DEFAULT_DELIVERY_CONFIG, ...config };
  const perKmRate = Number(cfg.perKmRate ?? 10);
  const minCharge = Number(cfg.minCharge ?? 20);
  const maxKm = Number(cfg.maxKm ?? 8.05);

  let km = null;
  let areaLabel = '';

  if (state.areaId === 'custom-gps' && state.gps && typeof state.gps.lat === 'number' && typeof state.gps.lng === 'number') {
    const liveGps = recalculateGpsKm(state.gps, cfg);
    km = liveGps.km;
    areaLabel = `GPS (${km.toFixed(2)} কিমি)`;
  } else {
    const preset = KALKINI_AREAS.find((a) => a.id === state.areaId) || KALKINI_AREAS[1] || KALKINI_AREAS[0];
    km = preset.km;
    areaLabel = preset.label;
  }

  if (km === null || Number.isNaN(km)) {
    return {
      allowed: false,
      km: null,
      areaLabel: 'লোকেশন নির্বাচন করুন',
      fee: 0,
      reason: 'অনুগ্রহ করে GPS লোকেশন দিন অথবা আপনার এলাকা সিলেক্ট করুন।'
    };
  }

  const roundedKm = Number(km.toFixed(2));
  if (roundedKm > maxKm) {
    return {
      allowed: false,
      km: roundedKm,
      areaLabel,
      fee: 0,
      reason: `দুঃখিত! আপনার দূরত্ব ${roundedKm} কিমি, যা ভুরঘাটা থেকে সর্বোচ্চ ডেলিভারি রেঞ্জ (${maxKm} কিমি / ৫ মাইল)-এর বাইরে।`
    };
  }

  const rawFee = Math.round(roundedKm * perKmRate);
  const fee = Math.max(minCharge, rawFee);

  return {
    allowed: true,
    km: roundedKm,
    areaLabel,
    fee,
    reason: null
  };
}

export function detectCurrentPosition(config = DEFAULT_DELIVERY_CONFIG) {
  const cfg = { ...DEFAULT_DELIVERY_CONFIG, ...config };
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('আপনার ব্রাউজারে GPS সাপোর্ট নেই।'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const km = getDistanceKm(lat, lng, Number(cfg.originLat), Number(cfg.originLng));
        resolve({ lat, lng, km: Number(km.toFixed(2)) });
      },
      () => reject(new Error('লোকেশন পারমিশন পাওয়া যায়নি। তালিকা থেকে আপনার এলাকা বেছে নিন।')),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}
