import { NextResponse } from "next/server";
import { Client } from "@googlemaps/google-maps-services-js";

const client = new Client({});

export async function POST(request: Request) {
  const { address } = await request.json();

  if (!address) {
    return NextResponse.json({ error: "Address is required" }, { status: 400 });
  }

  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

  // Fallback to OpenStreetMap Nominatim when Google Maps API key is not configured
  if (!GOOGLE_MAPS_API_KEY) {
    try {
      const nominatimRes = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          address
        )}`,
        {
          headers: {
            "User-Agent": "GeoVision/1.0 (local-dev)",
          },
        }
      );
      const nominatimData = await nominatimRes.json();
      const results = Array.isArray(nominatimData)
        ? nominatimData.map((item: any) => ({
            formatted_address: item.display_name,
            geometry: {
              location: {
                lat: parseFloat(item.lat),
                lng: parseFloat(item.lon),
              },
            },
          }))
        : [];
      return NextResponse.json({ results, status: results.length ? "OK" : "ZERO_RESULTS" });
    } catch (error) {
      console.error("Nominatim geocoding error:", error);
      return NextResponse.json(
        { error: "Failed to geocode address" },
        { status: 500 }
      );
    }
  }

  try {
    const response = await client.geocode({
      params: {
        address,
        key: GOOGLE_MAPS_API_KEY,
      },
    });

    return NextResponse.json(response.data);
  } catch (error) {
    console.error("Geocoding error:", error);
    return NextResponse.json(
      { error: "Failed to geocode address" },
      { status: 500 }
    );
  }
}
