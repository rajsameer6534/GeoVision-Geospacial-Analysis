"use server";
import ee from "@google/earthengine";
import { evaluate, getMapId } from "@/features/maps/utils/gee-eval-utils";
// Supabase removed for local testing

interface RasterDataResult {
  urlFormat: string;
  geojson: any;
  legendConfig: {
    labelNames: string[];
    palette: string[];
  };
  mapStats: Record<string, any>;
  extraDescription?: string;
}

interface visParams {
  palette?: string[];
  min?: number;
  max?: number;
}

export async function loadRasterData(
  datasetId: string,
  dataType: "Image" | "ImageCollection",
  geometry: any,
  startDate: string,
  endDate: string,
  divideValue: number,
  visParams: visParams,
  labelNames: string[]
): Promise<RasterDataResult> {
  // No authentication required for local testing

  let image;

  if (dataType === "ImageCollection") {
    const collection = ee
      .ImageCollection(datasetId)
      .filterBounds(geometry)
      .filterDate(startDate, endDate);

    // Check if collection is empty
    const count = await evaluate(collection.size());
    if (count === 0) {
      return {
        urlFormat: "",
        geojson: null,
        legendConfig: { labelNames: [], palette: [] },
        mapStats: {},
        extraDescription: "No data available for this area and date range.",
      };
    }

    image = collection.median();
  } else {
    image = ee.Image(datasetId);
  }

  // Check if the image contains bands
  const bandNames = (await evaluate(image.bandNames())) as any;
  if (!bandNames || bandNames.length === 0) {
    return {
      urlFormat: "",
      geojson: null,
      legendConfig: { labelNames: [], palette: [] },
      mapStats: {},
      extraDescription:
        "No bands available in this dataset for the selected area.",
    };
  }

  if (divideValue) {
    image = image.divide(divideValue);
  }

  const composite = image.clip(geometry);
  const { urlFormat } = (await getMapId(composite, visParams)) as any;
  const geojson = await evaluate(composite.geometry());
  let meanValue: number | null = null;
  try {
    const stats = (await evaluate(
      composite.reduceRegion({
        reducer: ee.Reducer.mean(),
        geometry,
        scale: 30,
        maxPixels: 1e9,
        bestEffort: true,
      })
    )) as Record<string, number> | null;
    if (stats) {
      const firstVal = Object.values(stats).find((v) => v != null);
      if (typeof firstVal === "number") {
        meanValue = firstVal;
      }
    }
  } catch {
    meanValue = null;
  }
  const legendConfig = {
    labelNames: labelNames.length ? labelNames : ["Value"],
    palette: visParams?.palette || [],
    min: visParams?.min,
    max: visParams?.max,
  };

  const mapStats = { meanValue };
  return {
    urlFormat,
    geojson,
    legendConfig,
    mapStats,
    extraDescription: `Data loaded from ${datasetId} between ${startDate} and ${endDate}.`,
  };
}
