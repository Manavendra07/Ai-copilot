import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Embedding models in order of preference (latest to stable fallback)
const EMBEDDING_MODELS = ['models/text-embedding-004', 'models/embedding-001'];

/**
 * Generate a vector embedding for a given text using Gemini embedding models.
 * Automatically falls back to older model if the latest returns 404.
 * @param {string} text - The text to embed.
 * @returns {Promise<number[]>} - The vector embedding.
 */
export async function generateEmbedding(text) {
  for (const modelName of EMBEDDING_MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.embedContent(text);
      return result.embedding.values;
    } catch (error) {
      const isNotFound = error.message?.includes('404') || error.message?.includes('not found');
      if (isNotFound && modelName !== EMBEDDING_MODELS[EMBEDDING_MODELS.length - 1]) {
        console.warn(`⚠️ Embedding model ${modelName} not found. Trying fallback...`);
        continue;
      }
      console.error("❌ Embedding generation failed:", error.message);
      throw error;
    }
  }
}
