import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { createClient } from '@supabase/supabase-js';
import axios from 'axios';
import * as cheerio from 'cheerio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const app = express();
app.use(cors());
app.use(express.json());

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY || '';
let supabase = null;

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey);
  console.log("🔥 Supabase connection initialized.");
} else {
  console.warn("⚠️ SUPABASE_URL or SUPABASE_KEY missing. Using local JSON fallback.");
}

// Extract readable Q&A context from Supabase JSONB rows
function extractReadableContext(supaRows) {
  return supaRows.map(row => {
    const d = row.data;
    if (typeof d === 'string') return d;
    if (typeof d === 'object' && d !== null) {
      if (d.question && d.answer_key) {
        const answer = d.answer && d.answer.trim() !== ''
          ? d.answer
          : `[No specific answer stored yet for: ${d.answer_key}]`;
        return `Q: ${d.question}\nA: ${answer}`;
      }
      return Object.entries(d)
        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
        .join('\n');
    }
    return String(d);
  }).join('\n---\n');
}

// Try calling Gemini with automatic model fallback and retry
async function callGemini(systemInstruction, formattedHistory, message) {
  // Models to try in order — if one hits rate limit, try the next
  const models = ['gemini-2.0-flash', 'gemini-2.5-pro', 'gemini-3-flash-preview'];

  for (const modelName of models) {
    try {
      console.log(`🤖 Trying model: ${modelName}`);
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.7,
        }
      });

      const chatSession = model.startChat({
        history: [
          { role: "user", parts: [{ text: systemInstruction }] },
          { role: "model", parts: [{ text: '{"reply": "Understood. I am ready to assist.", "suggestions": []}' }] },
          ...formattedHistory
        ]
      });

      const result = await chatSession.sendMessage(message);
      const responseText = result.response.text().trim();
      console.log(`✅ Response from ${modelName}`);
      return responseText;

    } catch (error) {
      const isRateLimit = error.message?.includes('429') || error.message?.includes('quota');
      if (isRateLimit && modelName !== models[models.length - 1]) {
        console.warn(`⚠️ ${modelName} rate limited. Trying next model...`);
        continue;
      }
      throw error; // Re-throw if it's not a rate limit or no models left
    }
  }
}

// Scrape a URL and return cleaned text content
async function scrapeUrl(url) {
  try {
    const { data } = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      },
      timeout: 10000
    });
    const $ = cheerio.load(data);
    
    // Remove script, style, and nav tags
    $('script, style, nav, footer, header').remove();
    
    // Get text and clean whitespace
    return $('body').text()
      .replace(/\s\s+/g, ' ')
      .trim()
      .substring(0, 15000); // Limit to ~15k chars for prompt safety
  } catch (error) {
    console.error(`❌ Scraping failed for ${url}:`, error.message);
    throw new Error(`Failed to scrape ${url}: ${error.message}`);
  }
}

app.post('/api/sync', async (req, res) => {
  const { companyId, url } = req.body;

  if (!companyId || !url) {
    return res.status(400).json({ error: "companyId and url are required." });
  }

  try {
    console.log(`🔄 Starting sync for ${companyId} from ${url}`);
    
    // 1. Scrape content
    const rawContent = await scrapeUrl(url);
    console.log(`📄 Scraped ${rawContent.length} characters.`);

    // 2. Use Gemini to extract Q&A
    const extractInstruction = `You are a data extraction expert. I will provide raw text from a website. 
Extract exactly 10 high-quality Questions and Answers (Q&A) that would be useful for a customer support AI.
Focus on: Services, Timings, Location, Contact, and General FAQ.

Respond ONLY with a JSON array of objects:
[{"question": "...", "answer": "...", "category": "..."}]`;

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
    const result = await model.generateContent([
      { text: extractInstruction },
      { text: `Raw Website Content:\n${rawContent}` }
    ]);

    const responseText = result.response.text().trim();
    let qaPairs;
    try {
      const cleaned = responseText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      qaPairs = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("❌ Extraction JSON parse failed:", responseText);
      throw new Error("Failed to structure extracted data.");
    }

    // 3. Update Supabase
    if (!supabase) {
      throw new Error("Supabase not connected. Cannot save synced data.");
    }

    const { error: deleteError } = await supabase
      .from(companyId)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete existing (be careful with this in production!)

    if (deleteError) console.warn("⚠️ Error clearing old data:", deleteError.message);

    const rowsToInsert = qaPairs.map(qa => ({
      data: {
        question: qa.question,
        answer: qa.answer,
        answer_key: qa.category || "general"
      },
      company_name: companyId.charAt(0).toUpperCase() + companyId.slice(1) // Placeholder
    }));

    const { error: insertError } = await supabase
      .from(companyId)
      .insert(rowsToInsert);

    if (insertError) throw insertError;

    console.log(`✅ Successfully synced ${qaPairs.length} rows to '${companyId}' table.`);

    return res.json({ 
      success: true, 
      message: `Synced ${qaPairs.length} entries from ${url}`,
      preview: qaPairs.slice(0, 2)
    });

  } catch (error) {
    console.error("❌ Sync error:", error.message);
    return res.status(500).json({ error: "Sync failed", detail: error.message });
  }
});

app.post('/api/chat', async (req, res) => {
  const { companyId, message, history } = req.body;

  if (!companyId || !message) {
    return res.status(400).json({ error: "companyId and message are required." });
  }

  try {
    const companyNames = {
      hospital: 'City Care Hospital',
      school: 'Greenwood High School',
      office: 'TechNova Solutions',
    };
    let companyName = companyNames[companyId] || companyId;
    let companyData = '';
    let dataFetchedFromSupabase = false;

    // 1. Fetch from Supabase
    if (supabase) {
      const tableName = companyId;
      const { data: supaData, error } = await supabase
        .from(tableName)
        .select('*');

      if (error) {
        console.error(`❌ Supabase fetch error for table '${tableName}':`, error.message);
      } else if (supaData && supaData.length > 0) {
        companyData = extractReadableContext(supaData);
        if (supaData[0].company_name) {
          companyName = supaData[0].company_name;
        }
        dataFetchedFromSupabase = true;
        console.log(`✅ Loaded ${supaData.length} rows from Supabase table '${tableName}'`);
      } else {
        console.warn(`⚠️ Table '${tableName}' exists but has no rows.`);
      }
    }

    // 2. Fallback to local JSON
    if (!dataFetchedFromSupabase) {
      const dataPath = path.join(__dirname, 'data', `${companyId}.json`);
      if (fs.existsSync(dataPath)) {
        companyData = fs.readFileSync(dataPath, 'utf8');
        console.log(`📂 Loaded local fallback: ${dataPath}`);
      } else {
        console.warn(`⚠️ No local file at ${dataPath} either.`);
        companyData = 'No specific company data is available at this time.';
      }
    }

    // 3. Build history — alternating roles, bot messages as JSON
    const validHistory = (history || []).filter(
      msg => msg.text && msg.text.trim() !== '' && msg.role
    );

    const formattedHistory = [];
    let lastRole = null;
    for (const msg of validHistory) {
      const geminiRole = msg.role === 'bot' ? 'model' : 'user';
      if (geminiRole === lastRole) continue;
      formattedHistory.push({
        role: geminiRole,
        parts: [{
          text: geminiRole === 'model'
            ? JSON.stringify({ reply: msg.text, suggestions: [] })
            : msg.text
        }]
      });
      lastRole = geminiRole;
    }

    // 4. System prompt — instructs AI for fuzzy/natural language matching
    const systemInstruction = `You are the official AI Copilot for ${companyName}.

COMPANY KNOWLEDGE BASE:
${companyData}

CRITICAL INSTRUCTIONS:
1. SMART MATCHING: The user will NOT ask questions exactly as written in the knowledge base. They will ask in their own words, in casual language, or even in Hinglish. You MUST understand the INTENT and match it to the closest knowledge base entry. Examples:
   - "tell me school timing" → match to "What are the school timings and working hours?"
   - "fees kitni hai" → match to fee-related questions
   - "koi sports hai kya" → match to sports/physical education questions
   - "doctor kab milega" → match to visiting hours or OPD timings

2. ANSWERING:
   - If a matching answer exists in the knowledge base, use it directly.
   - If the answer field is empty but the question matches, use your general domain knowledge to give a helpful answer as a representative of ${companyName}.
   - If no question matches at all, use your general knowledge and answer confidently.

3. PERSONA: NEVER say "based on provided data", "as an AI", or "I don't have that information". Always speak as if you ARE from ${companyName}.

4. FORMAT: Use markdown (bold, bullets) for clean, scannable answers.

5. SUGGESTIONS: Always generate exactly 2 relevant follow-up questions.

Respond ONLY with this exact JSON format:
{"reply": "your markdown answer here", "suggestions": ["Question 1?", "Question 2?"]}`;

    // 5. Call Gemini with automatic fallback
    const responseText = await callGemini(systemInstruction, formattedHistory, message);

    // 6. Safe JSON parse
    let parsed;
    try {
      const cleaned = responseText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("❌ JSON parse failed. Raw:", responseText);
      parsed = {
        reply: responseText || "Sorry, I could not process that. Please try again.",
        suggestions: ["Tell me more", "What else can you help with?"]
      };
    }

    return res.json(parsed);

  } catch (error) {
    console.error("❌ Server error:", error?.message || error);

    // Check if it's a rate limit error
    const isRateLimit = error.message?.includes('429') || error.message?.includes('quota');
    if (isRateLimit) {
      return res.status(429).json({
        reply: "⏳ **API rate limit reached.** The AI service is temporarily overloaded. Please wait a few seconds and try again.",
        suggestions: ["Try again in 10 seconds", "Ask a different question"]
      });
    }

    return res.status(500).json({
      error: "Internal Server Error",
      detail: error?.message || "Unknown error"
    });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));