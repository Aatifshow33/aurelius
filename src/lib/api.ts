import { auth } from "./firebase";

export async function postJson(path: "/api/scrape" | "/api/analyze" | "/api/send-email", body: object) {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Sign in to continue.");
  return fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}
