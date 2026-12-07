import { NextRequest, NextResponse } from "next/server";
import {
  getStaticCatalog,
  getStaticCatalogHi,
  getStaticCategories,
  getStaticUpdatesRaw,
} from "@/lib/static-data";

export const dynamic = "force-dynamic";

const STABLE_CACHE_CONTROL = "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400";
const FEED_CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ file: string }> }
) {
  const { file } = await context.params;
  try {
    switch (file) {
      case "categories.json": {
        const categories = await getStaticCategories();
        return NextResponse.json(categories, {
          headers: { "Cache-Control": STABLE_CACHE_CONTROL },
        });
      }
      case "exams-en.json": {
        const catalog = await getStaticCatalog();
        return NextResponse.json(catalog, {
          headers: { "Cache-Control": STABLE_CACHE_CONTROL },
        });
      }
      case "exams-hi.json": {
        const catalogHi = await getStaticCatalogHi();
        return NextResponse.json(catalogHi, {
          headers: { "Cache-Control": STABLE_CACHE_CONTROL },
        });
      }
      case "updates-en.json": {
        const { en } = await getStaticUpdatesRaw();
        return NextResponse.json(en, {
          headers: { "Cache-Control": FEED_CACHE_CONTROL },
        });
      }
      case "updates-hi.json": {
        const { hi } = await getStaticUpdatesRaw();
        return NextResponse.json(hi, {
          headers: { "Cache-Control": FEED_CACHE_CONTROL },
        });
      }
      default:
        return NextResponse.json({ error: "Catalog resource not found." }, { status: 404 });
    }
  } catch (err) {
    console.error(`[api/catalog/${file}] error:`, err);
    return NextResponse.json({ error: "Unable to load catalog resource." }, { status: 500 });
  }
}
