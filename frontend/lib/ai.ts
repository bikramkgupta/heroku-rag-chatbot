import { OpenAI } from "openai";
import { streamText, generateText } from "ai";

// Gradient AI client configuration
function getGradientClient() {
  const baseURL = (process.env.INFERENCE_ENDPOINT || "https://inference.do-ai.run") + "/v1";
  const apiKey = process.env.MODEL_ACCESS_KEY;

  if (!apiKey) {
    throw new Error("MODEL_ACCESS_KEY environment variable is required for Gradient AI");
  }

  return new OpenAI({
    baseURL,
    apiKey,
  });
}

// Embedding functions using Gradient AI
export async function embedText(text: string): Promise<number[]> {
  const embeddings = await embedTexts([text]);
  return embeddings[0];
}

// Simplified text processing for embeddings (remove overly aggressive sanitization)
function sanitizeForEmbedding(text: string): string {
  return text
    // Normalize whitespace and trim
    .replace(/\s+/g, ' ')
    .trim()
    // Truncate very long texts
    .slice(0, 2000);
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const client = getGradientClient();
  const model = "GTE Large EN v1.5"; // Available Gradient AI embedding model

  // Process texts with light sanitization
  const sanitizedTexts = texts.map(sanitizeForEmbedding);

  try {
    const response = await client.embeddings.create({
      model,
      input: sanitizedTexts,
    });

    return response.data.map((item: { embedding: number[] }) => item.embedding);
  } catch (error) {
    console.error("Embedding error:", error);
    throw new Error(`Embedding failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Reranking function - fallback to simple scoring for now
// Note: Gradient AI may not have reranking models, so we'll implement a simple fallback
export interface RerankResult {
  index: number;
  relevanceScore: number;
  document: string;
}

export async function rerankDocuments(
  query: string,
  documents: string[],
  topN: number = 5
): Promise<RerankResult[]> {
  console.warn("Reranking not available with Gradient AI, using simple text similarity");

  // Simple text similarity scoring based on query term overlap
  const queryWords = query.toLowerCase().split(/\s+/).filter(w => w.length > 2);

  const documentsWithScores = documents.map((document, index) => {
    const content = document.toLowerCase();
    const score = queryWords.reduce((acc, word) => {
      const matches = (content.match(new RegExp(word, 'g')) || []).length;
      return acc + matches;
    }, 0) / queryWords.length;

    return {
      index,
      relevanceScore: score,
      document,
    };
  });

  // Sort by score descending and return top N
  return documentsWithScores
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, topN);
}

// Chat functions
export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface Source {
  url: string;
  title: string;
  snippet: string;
  score: number;
}

const RAG_SYSTEM_PROMPT = `You are a helpful AI assistant that answers questions based on the provided context.

Instructions:
1. Answer the question based ONLY on the provided context
2. If the context doesn't contain enough information, say so clearly
3. Be concise and accurate
4. When citing sources, mention the page title if available

Context will be provided in the following format:
<context>
[Source title] (relevance: X%)
Content from the source...
</context>`;

export async function generateRAGResponse(
  query: string,
  context: string
): Promise<string> {
  const client = getGradientClient();

  const response = await client.chat.completions.create({
    model: "llama3.3-70b-instruct", // Gradient AI chat model
    messages: [
      { role: "system", content: RAG_SYSTEM_PROMPT },
      { role: "user", content: `Context:\n${context}\n\nQuestion: ${query}` },
    ],
  });

  return response.choices[0].message.content || "";
}

export async function* streamRAGResponse(
  query: string,
  context: string
): AsyncGenerator<string, void, unknown> {
  const client = getGradientClient();

  // Sanitize context to avoid potential issues (light sanitization)
  const sanitizedContext = context
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4000);

  try {
    const stream = await client.chat.completions.create({
      model: "llama3.3-70b-instruct",
      messages: [
        { role: "system", content: RAG_SYSTEM_PROMPT },
        { role: "user", content: `Context:\n${sanitizedContext}\n\nQuestion: ${query}` },
      ],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  } catch (error) {
    console.error("[AI] Streaming error:", error);
    yield `**Error:** ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`;
  }
}

export async function generateChatResponse(
  messages: ChatMessage[],
  context?: string
): Promise<string> {
  const systemPrompt = context
    ? `${RAG_SYSTEM_PROMPT}\n\n<context>\n${context}\n</context>`
    : "You are a helpful AI assistant.";

  const client = getGradientClient();

  const response = await client.chat.completions.create({
    model: "llama3.3-70b-instruct",
    messages: [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ],
  });

  return response.choices[0].message.content || "";
}

export async function* streamChatResponse(
  messages: ChatMessage[],
  context?: string
): AsyncGenerator<string, void, unknown> {
  const systemPrompt = context
    ? `${RAG_SYSTEM_PROMPT}\n\n<context>\n${context}\n</context>`
    : "You are a helpful AI assistant.";

  const client = getGradientClient();

  try {
    const stream = await client.chat.completions.create({
      model: "llama3.3-70b-instruct",
      messages: [
        { role: "system", content: systemPrompt },
        ...messages.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      ],
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        yield content;
      }
    }
  } catch (error) {
    console.error("[AI] Streaming error:", error);
    yield `**Error:** ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`;
  }
}

// Format context for RAG
export function formatContext(
  chunks: Array<{ content: string; title?: string; score?: number }>
): string {
  return chunks
    .map((chunk) => {
      const scoreStr = chunk.score
        ? ` (relevance: ${(chunk.score * 100).toFixed(1)}%)`
        : "";
      const title = chunk.title || "Unknown source";
      return `[${title}]${scoreStr}\n${chunk.content}`;
    })
    .join("\n\n---\n\n");
}