import axios from 'axios';
import * as cheerio from 'cheerio';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

async function scrapeUrl(url) {
  try {
    const { data } = await axios.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 10000
    });
    const $ = cheerio.load(data);
    $('script, style, nav, footer, header').remove();
    return $('body').text().replace(/\s\s+/g, ' ').trim().substring(0, 15000);
  } catch (error) {
    throw new Error(`Failed to scrape ${url}: ${error.message}`);
  }
}

async function testLogic() {
  const url = 'https://www.google.com/about/';
  console.log(`🔄 Scraping ${url}...`);
  const content = await scrapeUrl(url);
  console.log(`📄 Scraped ${content.length} chars.`);

  const extractInstruction = `Extract 3 Q&A pairs from this text for a hospital AI. Format as JSON array.`;
  const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });
  
  console.log("🤖 Extracting Q&A with Gemini...");
  const result = await model.generateContent([
    { text: extractInstruction },
    { text: content }
  ]);

  console.log("✅ Result:", result.response.text());
}

testLogic();
