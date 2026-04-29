import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import cors from "cors";
import * as cheerio from "cheerio";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // OSINT Scraper Endpoint
  app.post("/api/scrape", async (req, res) => {
    const { url, query } = req.body;
    if (!url && !query) {
      return res.status(400).json({ error: "URL or query is required" });
    }

    try {
      let targetUrl = url;
      if (query && !url) {
        if (query.includes(".")) {
          targetUrl = query.startsWith("http") ? query : `https://${query}`;
        } else {
          // If it's a search term, we'll try to find a relevant page
          // For simplicity in this demo environment, we'll suggest providing a URL
          return res.status(400).json({ error: "Search queries are not supported without a full URL. Please provide a domain (e.g. apple.com)." });
        }
      }

      console.log(`Scraping: ${targetUrl}`);
      const response = await fetch(targetUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
          "Cache-Control": "no-cache",
          "Pragma": "no-cache"
        },
        signal: AbortSignal.timeout(20000)
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => "");
        console.error(`Scraper target error [${response.status}]:`, errorBody.substring(0, 500));
        throw new Error(`Target ${targetUrl} returned HTTP ${response.status}. This URL might be protected or temporarily unavailable.`);
      }
      
      const html = await response.text();
      const $ = cheerio.load(html);
      
      // Remove noise
      $("script, style, nav, footer, header, svg, .cookie-banner, #cookie-law, iframe, noscript").remove();
      
      const title = $("title").first().text() || targetUrl;
      const text = $("body").text().replace(/\s+/g, " ").trim();

      if (text.length < 200) {
        throw new Error("Target page contains insufficient text for OSINT analysis. Try a different URL.");
      }

      res.json({ text: text.substring(0, 30000), title, url: targetUrl });
    } catch (error: any) {
      console.error("Scraping error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Email Sending Endpoint
  app.post("/api/send-email", async (req, res) => {
    const { to, subject, body } = req.body;
    
    if (!to || !body) {
      return res.status(400).json({ error: "Recipient and body are required" });
    }

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.log("MOCK EMAIL SENT (No API Key):", { to, subject, body });
      // Simulate success for demo purposes if no API key is provided
      await new Promise(resolve => setTimeout(resolve, 1000));
      return res.json({ success: true, message: "Mock email sent successfully (Configure RESEND_API_KEY for real delivery)." });
    }

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          from: "Aurelius OSINT <onboarding@resend.dev>",
          to,
          subject: subject || "Business Inquiry",
          text: body
        })
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "Failed to send email via Resend");

      res.json({ success: true, data });
    } catch (error: any) {
      console.error("Email sending error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
});
