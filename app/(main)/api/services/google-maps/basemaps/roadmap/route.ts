import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const x = searchParams.get("x");
  const y = searchParams.get("y");
  const z = searchParams.get("z");
  const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY;

  if (!x || !y || !z) {
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  }

  // Fallback to OpenStreetMap standard tiles when Google Maps API key is not configured
  const tileUrl = GOOGLE_MAPS_API_KEY
    ? `https://maps.googleapis.com/maps/vt?lyrs=r&x=${x}&y=${y}&z=${z}&key=${GOOGLE_MAPS_API_KEY}`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

  return NextResponse.redirect(tileUrl);
}
