"use server";

import {
  queryLocalRag,
  saveAndIndexPdfDocument,
} from "@/lib/rag/local-rag-store";

export async function saveRagDocument(
  file: File,
  numberOfPages: number,
  folderId: string | null
) {
  return await saveAndIndexPdfDocument(file, numberOfPages, folderId);
}

export async function answerQuery(query: string) {
  return await queryLocalRag(query, 5);
}
