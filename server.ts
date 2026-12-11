import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { config as loadDotenv } from "dotenv";
import { requireSession } from "./server/session.ts";
import { readPublicPage } from "./server/public-page.ts";
import { processLeadData } from "./server/ai.ts";
import * as cheerio from "cheerio";

async function startServer() {
  const app = express();
  const PORT = 3000;

  loadDotenv({ path: [".env.local", ".env"], quiet: true });
  app.use("/api", requireSession);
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

      const { html, url: finalUrl } = await readPublicPage(targetUrl);
      const $ = cheerio.load(html);
      
      // Remove noise
      $("script, style, nav, footer, header, svg, .cookie-banner, #cookie-law, iframe, noscript").remove();
      
      const title = $("title").first().text() || finalUrl;
      const text = $("body").text().replace(/\s+/g, " ").trim();

      if (text.length < 200) {
        throw new Error("Target page contains insufficient text for OSINT analysis. Try a different URL.");
      }

      res.json({ text: text.substring(0, 30000), title, url: finalUrl });
    } catch (error: any) {
      console.error("Scraping error:", error);
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/analyze", async (req, res) => {
    const { text, url } = req.body ?? {};
    if (typeof text !== "string" || !text.trim() || text.length > 30000 ||
        typeof url !== "string" || url.length > 2048) {
      return res.status(400).json({ error: "Invalid source data" });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: "Lead analysis is not configured" });
    }
    const lead = await processLeadData(text, url);
    if (!lead) return res.status(502).json({ error: "Lead analysis unavailable" });
    return res.json(lead);
  });

  // Email Sending Endpoint
  app.post("/api/send-email", async (req, res) => {
    const { to, subject, body } = req.body;
    
    if (!to || !body) {
      return res.status(400).json({ error: "Recipient and body are required" });
    }

    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      return res.status(503).json({ error: "Email delivery is not configured" });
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
