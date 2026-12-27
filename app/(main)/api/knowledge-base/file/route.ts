import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import { findStoredDocumentByName } from "@/lib/rag/local-rag-store";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get("name");

  if (!name) {
    return NextResponse.json(
      { error: "Document name is required" },
      { status: 400 }
    );
  }

  const doc = await findStoredDocumentByName(name);
  if (!doc || !doc.file_path) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }

  try {
    const fileBuffer = await fs.readFile(doc.file_path);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${encodeURIComponent(doc.name)}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Stored PDF file could not be read" },
      { status: 404 }
    );
  }
}
