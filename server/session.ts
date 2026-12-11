import type { NextFunction, Request, Response } from "express";
import firebaseConfig from "../firebase-applet-config.json" with { type: "json" };

export async function requireSession(req: Request, res: Response, next: NextFunction) {
  const token = /^Bearer (\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
  if (!token) return res.status(401).json({ error: "Sign in to continue" });

  try {
    const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(firebaseConfig.apiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      const status = response.status >= 500 || response.status === 429 ? 503 : 401;
      return res.status(status).json({ error: status === 503 ? "Authentication unavailable" : "Invalid session" });
    }
    const { users } = await response.json();
    if (users?.length !== 1 || !users[0]?.localId || users[0].disabled) {
      return res.status(401).json({ error: "Invalid session" });
    }
  } catch {
    return res.status(503).json({ error: "Authentication unavailable" });
  }
  next();
}
