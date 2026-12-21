import { requestToken } from "./request-token.ts";
import { sendUpload } from "./send-upload.ts";

export async function uploadForReview(kind: string, content: unknown): Promise<void> {
  await sendUpload(await requestToken(), kind, content);

  console.log("Uploaded. The result appears in the Blast Inspector check on the pull request.");
}
