import { lookup } from "node:dns/promises";
import { get as httpGet } from "node:http";
import { get as httpsGet } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

const maxPageBytes = 2 * 1024 * 1024;

export function isPublicAddress(address: string): boolean {
  const ip = ipaddr.parse(address);
  if (ip.range() !== "unicast") return false;
  if (ip.kind() === "ipv4") {
    // The installed ipaddr.js version omits the IPv4 benchmark network.
    return !(ip as ipaddr.IPv4).match(ipaddr.IPv4.parse("198.18.0.0"), 15);
  }
  const v6 = ip as ipaddr.IPv6;
  return v6.match(ipaddr.IPv6.parse("2000::"), 3)
    && !v6.match(ipaddr.IPv6.parse("2001::"), 23)
    && !v6.match(ipaddr.IPv6.parse("3fff::"), 20);
}

export async function readPublicPage(input: string): Promise<{ html: string; url: string }> {
  const signal = AbortSignal.timeout(20000);
  let url = new URL(input);
  for (let hop = 0; hop <= 4; hop++) {
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) {
      throw new Error("A public web page on a standard HTTP or HTTPS port is required.");
    }
    const hostname = url.hostname.replace(/^\[|\]$/g, "");
    const records = isIP(hostname) ? [{ address: hostname }] : await lookup(hostname, { all: true });
    if (!records.length || records.some(({ address }) => !isPublicAddress(address))) {
      throw new Error("A public web page is required.");
    }
    // Connect to the validated numeric address. Keep the original host for HTTP and TLS.
    const get = url.protocol === "https:" ? httpsGet : httpGet;
    const res = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
      get({
        hostname: records[0].address,
        path: url.pathname + url.search,
        servername: isIP(hostname) ? undefined : hostname,
        headers: { Host: url.host, Accept: "text/html,application/xhtml+xml", "User-Agent": "Aurelius/1.0" },
        agent: false,
        signal,
      }, resolve).on("error", reject);
    });
    const status = res.statusCode ?? 0;
    if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    if (status < 200 || status >= 300) {
      res.destroy();
      throw new Error("The source website could not return that page.");
    }
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of res) {
      length += chunk.length;
      if (length > maxPageBytes) {
        res.destroy();
        throw new Error("The source page is too large.");
      }
      chunks.push(chunk);
    }
    return { html: Buffer.concat(chunks).toString("utf8"), url: url.href };
  }
  throw new Error("Too many redirects.");
}
