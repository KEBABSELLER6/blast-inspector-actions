const uploadUrl = "https://api.blast-inspector.dev/v1/upload";

export async function sendUpload(token: string, kind: string, content: unknown): Promise<void> {
  const response = await fetch(uploadUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ kind, content }),
  });

  if (!response.ok) {
    throw new Error(
      `Blast Inspector refused the upload (${response.status}): ${await response.text()}`,
    );
  }
}
