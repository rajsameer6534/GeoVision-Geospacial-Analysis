"use server";
import {
  handlePdfFile,
  handleDocxFile,
  handleTextFile,
} from "@/utils/general/document-utils";
import { saveRagDocument } from "@/app/actions/rag-actions";
import {
  deleteStoredDocument,
  findStoredDocumentByName,
  listStoredDocuments,
} from "@/lib/rag/local-rag-store";

export async function fetchDocumentFiles(): Promise<DocumentFile[]> {
  const docs = await listStoredDocuments();
  return docs.map((d) => ({
    id: d.id,
    name: d.name,
    owner: d.owner,
    numberOfPages: d.numberOfPages,
    folder_id: d.folder_id,
    created_at: new Date(d.created_at),
  }));
}

export async function fetchByDocumentName(
  fileName: string
): Promise<DocumentFile | null> {
  const doc = await findStoredDocumentByName(fileName);
  if (!doc) return null;
  return {
    id: doc.id,
    name: doc.name,
    owner: doc.owner,
    numberOfPages: doc.numberOfPages,
    folder_id: doc.folder_id,
    created_at: new Date(doc.created_at),
  };
}

export async function createDocument(formData: FormData): Promise<void> {
  const folderId = formData.get("folderId") as string | null;
  const file = formData.get("file") as File;

  if (!file) {
    throw new Error("No file provided");
  }

  let numberOfPages = 1;
  const fileType = file.type;

  if (fileType === "application/pdf") {
    const pages = await handlePdfFile(file);
    numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
  } else if (
    fileType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const pages = await handleDocxFile(file);
    numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
  } else if (fileType === "text/plain") {
    const pages = await handleTextFile(file);
    numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
  } else {
    throw new Error("Unsupported file type");
  }

  await saveRagDocument(file, numberOfPages, folderId);
}

export async function deleteDocument(id: number): Promise<void> {
  await deleteStoredDocument(id);
}

export async function fetchDocumentsFolders(): Promise<any[]> {
  const docs = await listStoredDocuments();
  const folderIds = Array.from(
    new Set(docs.map((d) => d.folder_id).filter(Boolean))
  );
  return folderIds.map((id) => ({ id, name: id }));
}

export async function createDocumentFolder(folderName: string): Promise<any> {
  return {
    id: folderName,
    name: folderName,
    created_at: new Date().toISOString(),
    owner: "local-user-id",
  };
}

export async function deleteDocumentFolder(folderId: string): Promise<void> {
  console.log(`Deleting folder ${folderId}`);
}

export async function processAndUploadDocumentFile({
  file,
  folderId,
}: {
  file: File;
  folderId?: string | null;
}): Promise<{ success: boolean; error?: string }> {
  try {
    let numberOfPages = 1;
    const fileType = file.type;

    if (fileType === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      const pages = await handlePdfFile(file);
      numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
    } else if (
      fileType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
      const pages = await handleDocxFile(file);
      numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
    } else if (fileType === "text/plain") {
      const pages = await handleTextFile(file);
      numberOfPages = typeof pages === "string" ? parseInt(pages) || 1 : pages;
    } else {
      return { success: false, error: "Unsupported file type" };
    }

    await saveRagDocument(file, numberOfPages, folderId || null);
    return { success: true };
  } catch (err: any) {
    console.error("Failed to process and upload document:", err);
    return {
      success: false,
      error: err?.message || "Failed to index document",
    };
  }
}

export async function deleteDocumentFile(
  id: number
): Promise<{ success: boolean; message: string }> {
  return await deleteStoredDocument(id);
}
