import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export default function PartnerMap({ origin, partners = [], onSelectPartner, height = 360 }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const centerLat = Number(origin?.latitude || 19.2403);
    const centerLon = Number(origin?.longitude || 73.1305);

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLon],
      zoom: 13,
      scrollWheelZoom: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layerGroup;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const rLat = Number(origin?.latitude || 19.2403);
    const rLon = Number(origin?.longitude || 73.1305);
    const points = [[rLat, rLon]];

    L.circleMarker([rLat, rLon], {
      radius: 10,
      color: "#002970",
      weight: 3,
      fillColor: "#00baf2",
      fillOpacity: 0.9
    })
      .bindPopup("<strong>Your Location (Rider)</strong>")
      .addTo(group);

    for (const p of partners) {
      if (p.latitude == null || p.longitude == null) continue;
      const pLat = Number(p.latitude);
      const pLon = Number(p.longitude);
      points.push([pLat, pLon]);

      const isRental = p.partner_type === "RENTAL";
      const marker = L.circleMarker([pLat, pLon], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: isRental ? "#0077d4" : "#e5482b",
        fillOpacity: 0.95
      }).addTo(group);

      const popupHtml = `
        <div style="font-family: Bricolage Grotesque, sans-serif; min-width: 170px;">
          <strong style="color:#002970;">${p.name}</strong><br/>
          <span style="font-size:12px;color:#526b94;">${p.partner_type} · ${p.vehicle_type || ""}</span><br/>
          <div style="margin-top:4px;font-size:12px;">
            <strong>₹${p.price_per_day}/${p.price_unit}</strong> · ${p.distanceKm} km · Units: ${p.available_units}
          </div>
          <div style="font-size:10px;color:#777;margin-top:2px;">Synthetic Demo Partner</div>
        </div>
      `;
      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        onSelectPartner?.(p);
      });
    }

    if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 14 });
    } else {
      map.setView([rLat, rLon], 13);
    }
  }, [origin?.latitude, origin?.longitude, partners, onSelectPartner]);

  return (
    <div>
      <div
        ref={containerRef}
        style={{
          height,
          width: "100%",
          borderRadius: 16,
          border: "1px solid #c7dcff",
          overflow: "hidden",
          zIndex: 1
        }}
      />
      <div className="mono muted" style={{ fontSize: 11, marginTop: 6, display: "flex", gap: 14, flexWrap: "wrap" }}>
        <span>🔵 Rider Origin</span>
        <span>🔷 Rental Partner</span>
        <span>🔴 Garage Partner</span>
      </div>
    </div>
  );
}
