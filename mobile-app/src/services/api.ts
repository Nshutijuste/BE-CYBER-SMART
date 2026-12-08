export const DEFAULT_API_BASE = "http://10.0.2.2:8001/api/v1";

export async function checkUrlOnline(url: string, apiBase = DEFAULT_API_BASE) {
  const res = await fetch(`${apiBase}/extension/check-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function lookupOfficialSender(query: string, apiBase = DEFAULT_API_BASE) {
  const res = await fetch(
    `${apiBase}/institutions/lookup/sender?q=${encodeURIComponent(query)}`,
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
