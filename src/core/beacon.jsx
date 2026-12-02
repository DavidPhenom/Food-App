import { useEffect } from 'react';
import { A } from '../store';

/* While a rider is online, report the position to FoodVerse operations (not to customers). Stops the moment they go offline. */
export function RiderBeacon() {
  useEffect(() => {
    if (!navigator.geolocation) return undefined;
    const w = navigator.geolocation.watchPosition(p => A.live.beacon({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, ts: p.timestamp }), () => {}, { enableHighAccuracy: false, maximumAge: 30000, timeout: 30000 });
    return () => navigator.geolocation.clearWatch(w);
  }, []);
  return null;
}
