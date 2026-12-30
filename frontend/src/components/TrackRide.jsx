import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png'
});

const API_URL = window.location.hostname === 'localhost'
  ? 'http://localhost:10000'
  : 'https://ride-backend-w2o0.onrender.com';

function FitRoute({ points }) {
  const map = useMap();
  const fittedKey = useRef('');
  useEffect(() => {
    const key = points.length ? `${points[0].join(',')}:${points[points.length - 1].join(',')}` : '';
    if (!key || key === fittedKey.current) return;
    fittedKey.current = key;
    if (points.length > 1) map.fitBounds(points, { padding: [32, 32] });
    else if (points.length === 1) map.setView(points[0], 14);
  }, [map, points]);
  return null;
}

function TrackRide() {
  const { shareToken } = useParams();
  const [ride, setRide] = useState(null);
  const [error, setError] = useState('');
  const points = useMemo(() => {
    if (!ride) return [];
    const route = ride.routeGeometry || [];
    return route.length ? route : [ride.pickupLocation, ride.dropLocation]
      .filter(Boolean).map(({ lat, lng }) => [lat, lng]);
  }, [ride]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      try {
        const response = await axios.get(`${API_URL}/api/track/${shareToken}`);
        if (mounted) { setRide(response.data.ride); setError(''); }
      } catch (requestError) {
        if (mounted) setError(requestError.response?.data?.error || 'Tracking is unavailable.');
      }
    };
    load();
    const timer = setInterval(load, 5000);
    return () => { mounted = false; clearInterval(timer); };
  }, [shareToken]);

  const driverPosition = ride?.driverLocation?.lat != null && ride?.driverLocation?.lng != null
    ? [ride.driverLocation.lat, ride.driverLocation.lng]
    : null;

  return (
    <main className="public-track-page">
      <section className="public-track-card">
        <header><span className="public-track-brand">RIDE</span><span className="public-track-live">Live ride tracking</span></header>
        {error ? <p className="public-track-error">{error}</p> : !ride ? <p>Loading ride location…</p> : <>
          <div className="public-track-driver">
            <div><strong>{ride.driver?.name || 'Driver assigned'}</strong><span>{ride.driver?.vehicleType || 'Ride'} · {ride.driver?.vehicleNumber || 'Vehicle details unavailable'}</span></div>
            <b>{ride.status}</b>
          </div>
          <div className="public-track-map">
            <MapContainer center={points[0] || [20.5937, 78.9629]} zoom={12} scrollWheelZoom>
              <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
              <FitRoute points={points} />
              {points.length > 1 && <Polyline positions={points} color="#2563eb" weight={5} />}
              {points[0] && <Marker position={points[0]} />}
              {points.length > 1 && <Marker position={points[points.length - 1]} />}
              {driverPosition && <Marker position={driverPosition} />}
            </MapContainer>
          </div>
          <p className="public-track-refresh">Location refreshes automatically every 5 seconds.</p>
        </>}
      </section>
    </main>
  );
}

export default TrackRide;
