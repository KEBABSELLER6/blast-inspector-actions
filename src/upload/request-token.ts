const audience = "https://api.blast-inspector.dev";

export async function requestToken(): Promise<string> {
  const requestUrl = process.env["ACTIONS_ID_TOKEN_REQUEST_URL"];
  const requestToken = process.env["ACTIONS_ID_TOKEN_REQUEST_TOKEN"];

  if (!requestUrl || !requestToken) {
    throw new Error(
      'GitHub gave this job no token. Add "id-token: write" to its permissions. Pull requests from forks can\'t get one.',
    );
  }

  const url = new URL(requestUrl);
  url.searchParams.set("audience", audience);

  const response = await fetch(url, { headers: { Authorization: `Bearer ${requestToken}` } });

  if (!response.ok) {
    throw new Error(`GitHub refused to give this job a token (${response.status})`);
  }

  const { value } = (await response.json()) as { value: string };
  console.log(`::add-mask::${value}`);

  return value;
}
