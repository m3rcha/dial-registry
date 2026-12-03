/**
 * Encodes a SetupCodePayload into `dial:v1:<base64url(RFC1950 zlib(json))>`
 * using the browser's native CompressionStream('deflate') (RFC 1950 zlib format).
 */
export async function encodeSetupCode(payload) {
  const json = JSON.stringify(payload);
  const inputBytes = new TextEncoder().encode(json);

  const stream = new Blob([inputBytes])
    .stream()
    .pipeThrough(new CompressionStream("deflate"));

  const compressedBuffer = await new Response(stream).arrayBuffer();
  const bytes = new Uint8Array(compressedBuffer);

  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }

  const base64url = btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  return `dial:v1:${base64url}`;
}

export function buildDeepLink(code) {
  return `dial://import?code=${encodeURIComponent(code)}`;
}
