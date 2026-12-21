import { readPlan } from "./read-plan.ts";
import { sanitizePlan } from "./sanitize-plan.ts";
import { readInput } from "../runner/read-input.ts";
import { reportFailure } from "../runner/report-failure.ts";
import { uploadForReview } from "../upload/upload-for-review.ts";

try {
  const plan = await readPlan(readInput("plan"));

  await uploadForReview("terraform-plan", sanitizePlan(plan));
} catch (error) {
  reportFailure(error);
}
