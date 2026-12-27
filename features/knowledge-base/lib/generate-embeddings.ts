import { embed, embedMany } from "ai";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { getGeminiEmbeddingModel } from "@/lib/ai/gemini";

export const generateChunks = new RecursiveCharacterTextSplitter({
  chunkSize: 800,
  chunkOverlap: 80,
  lengthFunction: (input) => input.length,
});

export const generateEmbeddings = {
  async embedQuery(text: string): Promise<number[]> {
    const { embedding } = await embed({
      model: getGeminiEmbeddingModel(),
      value: text,
    });
    return embedding;
  },
  async embedDocuments(texts: string[]): Promise<number[][]> {
    const { embeddings } = await embedMany({
      model: getGeminiEmbeddingModel(),
      values: texts,
    });
    return embeddings;
  },
};
