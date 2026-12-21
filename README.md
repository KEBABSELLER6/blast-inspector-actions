# Blast Inspector actions

Rate the risk of an infrastructure change before you merge it.

## Terraform and OpenTofu

Run the plan in your own job and pass it on as JSON. Your cloud credentials stay in your job.

```yaml
on:
  pull_request:

jobs:
  plan:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
    steps:
      # check out, set up OpenTofu or Terraform, log in to your cloud and run init
      - run: tofu plan -out=tfplan
      - run: tofu show -json tfplan > plan.json
      - uses: KEBABSELLER6/blast-inspector-actions/terraform-plan@main
        with:
          plan: plan.json
```

- The [Blast Inspector](https://blast-inspector.dev) GitHub App has to be installed on the repository.
- `id-token: write` lets the action prove which repository it runs in.
- Set `tofu_wrapper: false` in `opentofu/setup-opentofu`, or `terraform_wrapper: false` in `hashicorp/setup-terraform`. Their wrappers can add text to `plan.json`.
- Don't upload `plan.json` as an artifact, it contains your secrets in plain text.

The action masks sensitive values before it uploads the plan. The result appears in the Blast Inspector check on the pull request.
