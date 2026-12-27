"use client";

import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, Search } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import useZoomRequestStore from "../stores/use-map-zoom-request-store";
import useToastMessageStore from "@/stores/use-toast-message-store";

interface GeocodeResponse {
  results: { geometry: any }[];
  error?: string;
}

interface PlaceSuggestion {
  placeId: string;
  description: string;
}

// Module-level singleton prevents duplicate Google Maps JS API <script> injection
// across React StrictMode double-mounts, HMR reloads, or component remounts.
let googleMapsLoaderPromise: Promise<boolean> | null = null;

function ensureGoogleMapsLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.google?.maps?.places) return Promise.resolve(true);
  if (googleMapsLoaderPromise) return googleMapsLoaderPromise;

  googleMapsLoaderPromise = (async () => {
    try {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src*="maps.googleapis.com/maps/api/js"]'
      );
      if (existingScript) {
        if (window.google?.maps?.places) return true;
        return await new Promise<boolean>((resolve) => {
          existingScript.addEventListener("load", () => resolve(Boolean(window.google?.maps?.places)), { once: true });
          existingScript.addEventListener("error", () => resolve(false), { once: true });
        });
      }

      const res = await fetch("/api/services/google-maps/places");
      const data = await res.json();
      if (!res.ok || !data.scriptUrl) {
        return false;
      }

      return await new Promise<boolean>((resolve) => {
        const script = document.createElement("script");
        script.src = data.scriptUrl;
        script.async = true;
        script.defer = true;
        script.onload = () => resolve(Boolean(window.google?.maps?.places));
        script.onerror = () => resolve(false);
        document.head.appendChild(script);
      });
    } catch (err) {
      console.error("Error fetching Google Maps script:", err);
      return false;
    }
  })();

  return googleMapsLoaderPromise;
}

export default function AddressSearch() {
  const [address, setAddress] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const autocompleteService =
    useRef<google.maps.places.AutocompleteService | null>(null);
  const placesReady = useRef(false);
  const { setToastMessage } = useToastMessageStore();

  const setZoomToAddressRequest = useZoomRequestStore(
    (state) => state.setZoomToAddressRequest
  );

  useEffect(() => {
    let active = true;
    ensureGoogleMapsLoaded().then((loaded) => {
      if (!active || !loaded || !window.google?.maps?.places) return;
      placesReady.current = true;
      // Only instantiate legacy AutocompleteService if new AutocompleteSuggestion API is unavailable
      if (
        !(window.google.maps.places as any).AutocompleteSuggestion &&
        window.google.maps.places.AutocompleteService
      ) {
        autocompleteService.current =
          new window.google.maps.places.AutocompleteService();
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (error) {
      setToastMessage(error, "error");
    }
  }, [error, setToastMessage]);

  const handleAddressChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target.value;
    setAddress(input);

    if (!input || !placesReady.current || !window.google?.maps?.places) {
      setSuggestions([]);
      return;
    }

    const AutocompleteSuggestion = (window.google.maps.places as any)
      .AutocompleteSuggestion;

    if (AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
      try {
        const { suggestions: rawSuggestions } =
          await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input });
        const mapped: PlaceSuggestion[] = (rawSuggestions || [])
          .map((item: any) => {
            const pred = item?.placePrediction;
            const text = pred?.text?.toString?.() || "";
            return text
              ? { placeId: pred.placeId || text, description: text }
              : null;
          })
          .filter(Boolean);
        setSuggestions(mapped);
      } catch {
        setSuggestions([]);
      }
      return;
    }

    if (autocompleteService.current) {
      autocompleteService.current.getPlacePredictions(
        { input },
        (predictions, status) => {
          if (
            status === window.google.maps.places.PlacesServiceStatus.OK &&
            predictions
          ) {
            setSuggestions(
              predictions.map((p) => ({
                placeId: p.place_id,
                description: p.description,
              }))
            );
          } else {
            setSuggestions([]);
          }
        }
      );
    }
  };

  const handleSuggestionClick = (suggestion: PlaceSuggestion) => {
    setAddress(suggestion.description);
    setSuggestions([]);
    handleGeocode(suggestion.description);
  };

  const handleGeocode = async (addressOverride?: string) => {
    const queryAddress = addressOverride || address;
    if (!queryAddress.trim()) return;
    try {
      setLoading(true);
      const response = await fetch("/api/services/google-maps/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: queryAddress }),
      });

      const data: GeocodeResponse = await response.json();

      if (response.ok && data.results && data.results[0]) {
        setError(null);
        setZoomToAddressRequest(data.results[0].geometry.location);
        setOpen(false);
      } else {
        setError(data.error || "Failed to geocode address.");
      }
    } catch {
      setError("An error occurred while fetching the geocode.");
    }
    setLoading(false);
    setAddress("");
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="bg-background rounded-xl [&_svg]:size-5"
            >
              <Search className="text-foreground" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Search Address</TooltipContent>
      </Tooltip>
      <PopoverContent className="w-80">
        <div className="relative">
          <Input
            value={address}
            onChange={handleAddressChange}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleGeocode();
              }
            }}
            placeholder="Enter an address"
            className="w-full pl-10"
          />
          <Button
            onClick={() => handleGeocode()}
            variant="ghost"
            className="absolute inset-y-0 left-0 flex items-center px-2"
            disabled={loading}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin text-foreground" />
            ) : (
              <Search className="w-4 h-4 text-foreground" />
            )}
          </Button>
        </div>
        {suggestions.length > 0 && (
          <ul className="mt-2 max-h-60 overflow-y-auto border border-stone-600 rounded-md bg-background">
            {suggestions.map((suggestion) => (
              <li
                key={suggestion.placeId}
                className="cursor-pointer p-2 hover:bg-muted text-sm"
                onClick={() => handleSuggestionClick(suggestion)}
              >
                {suggestion.description}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
