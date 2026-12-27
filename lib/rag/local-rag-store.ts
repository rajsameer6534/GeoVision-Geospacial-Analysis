import fs from "fs/promises";
import path from "path";
import { WebPDFLoader } from "@langchain/community/document_loaders/web/pdf";
import { generateChunks, generateEmbeddings } from "@/features/knowledge-base/lib/generate-embeddings";

const RAG_DIR = path.join(process.cwd(), ".local-rag");
const FILES_DIR = path.join(RAG_DIR, "files");
const DOCS_META_PATH = path.join(RAG_DIR, "documents.json");
const CHUNKS_PATH = path.join(RAG_DIR, "chunks.json");

export interface StoredDocumentMeta {
  id: number;
  name: string;
  owner: string;
  number_of_pages: number;
  numberOfPages: number;
  file_path: string;
  folder_id: string | null;
  created_at: string;
}

export interface StoredChunk {
  fileId: number;
  fileName: string;
  pageNumber: number;
  pageContent: string;
  embedding: number[];
}

async function ensureDirs() {
  await fs.mkdir(FILES_DIR, { recursive: true });
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile(filePath: string, data: unknown) {
  await ensureDirs();
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf8");
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function listStoredDocuments(): Promise<StoredDocumentMeta[]> {
  return readJsonFile<StoredDocumentMeta[]>(DOCS_META_PATH, []);
}

export async function findStoredDocumentByName(
  name: string
): Promise<StoredDocumentMeta | null> {
  const docs = await listStoredDocuments();
  return docs.find((d) => d.name === name) || null;
}

export async function saveAndIndexPdfDocument(
  file: File,
  numberOfPages: number,
  folderId: string | null
): Promise<StoredDocumentMeta> {
  await ensureDirs();
  const id = Date.now();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const savedFilePath = path.join(FILES_DIR, `${id}-${safeName}`);
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(savedFilePath, buffer);

  // Extract page-by-page text from PDF
  const blob = new Blob([buffer], { type: file.type || "application/pdf" });
  const loader = new WebPDFLoader(blob, { splitPages: true });
  const pageDocs = await loader.load();

  const chunkRecords: Array<{ pageNumber: number; pageContent: string }> = [];
  for (let idx = 0; idx < pageDocs.length; idx++) {
    const pageDoc = pageDocs[idx];
    const pageNum = pageDoc.metadata?.loc?.pageNumber ?? idx + 1;
    const text = (pageDoc.pageContent || "").trim();
    if (!text) continue;
    const split = await generateChunks.splitText(text);
    for (const chunkText of split) {
      if (chunkText.trim()) {
        chunkRecords.push({
          pageNumber: pageNum,
          pageContent: chunkText.trim(),
        });
      }
    }
  }

  let embeddings: number[][] = [];
  if (chunkRecords.length > 0) {
    embeddings = await generateEmbeddings.embedDocuments(
      chunkRecords.map((c) => c.pageContent)
    );
  }

  const newChunks: StoredChunk[] = chunkRecords.map((c, i) => ({
    fileId: id,
    fileName: file.name,
    pageNumber: c.pageNumber,
    pageContent: c.pageContent,
    embedding: embeddings[i] || [],
  }));

  const existingChunks = await readJsonFile<StoredChunk[]>(CHUNKS_PATH, []);
  await writeJsonFile(CHUNKS_PATH, [...existingChunks, ...newChunks]);

  const actualPages = pageDocs.length || numberOfPages || 1;
  const meta: StoredDocumentMeta = {
    id,
    name: file.name,
    owner: "local-user-id",
    number_of_pages: actualPages,
    numberOfPages: actualPages,
    file_path: savedFilePath,
    folder_id: folderId,
    created_at: new Date().toISOString(),
  };

  const existingDocs = await listStoredDocuments();
  await writeJsonFile(DOCS_META_PATH, [meta, ...existingDocs]);

  return meta;
}

export async function deleteStoredDocument(
  id: number
): Promise<{ success: boolean; message: string }> {
  const docs = await listStoredDocuments();
  const target = docs.find((d) => d.id === id);
  if (!target) {
    return { success: false, message: "Document not found" };
  }

  if (target.file_path) {
    await fs.unlink(target.file_path).catch(() => {});
  }

  const remainingDocs = docs.filter((d) => d.id !== id);
  await writeJsonFile(DOCS_META_PATH, remainingDocs);

  const chunks = await readJsonFile<StoredChunk[]>(CHUNKS_PATH, []);
  const remainingChunks = chunks.filter((c) => c.fileId !== id);
  await writeJsonFile(CHUNKS_PATH, remainingChunks);

  return { success: true, message: "Document deleted successfully" };
}

export async function queryLocalRag(query: string, topK = 5) {
  const chunks = await readJsonFile<StoredChunk[]>(CHUNKS_PATH, []);
  if (chunks.length === 0) {
    return [];
  }

  const queryEmbedding = await generateEmbeddings.embedQuery(query);
  const scored = chunks
    .map((chunk) => ({
      chunk,
      similarity: cosineSimilarity(queryEmbedding, chunk.embedding),
    }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK)
    .filter((item) => item.similarity > 0.25);

  return scored.map(({ chunk, similarity }) => ({
    pageContent: chunk.pageContent,
    metadata: {
      loc: {
        pageNumber: chunk.pageNumber,
        lines: { from: 1, to: 1 },
      },
      pdf: {
        info: {
          Title: chunk.fileName,
        },
      },
      fileName: chunk.fileName,
      fileId: chunk.fileId,
      similarity,
    },
  }));
}
