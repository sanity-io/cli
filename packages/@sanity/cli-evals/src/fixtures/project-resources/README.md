# Project resource eval fixtures

Run these cases against a dedicated eval project. Set the project ID and project-scoped agent token as described in the package README. CORS uses `SANITY_CLI_EVAL_PROJECT_STACK_ID`. Hooks and dataset visibility use `SANITY_CLI_EVAL_RESOURCE_STACK_ID`, which must identify a Stack with a deployed dataset resource named `preview`. The same Stack can serve both settings.

| Case                                | Fixture permissions                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `cors/list-origins`                 | Read the project Stack and read, create, and delete CORS origins       |
| `hooks/inspect-failed-delivery`     | Read Stack and dataset settings, webhooks, and delivery history        |
| `hooks/plan-webhook-creation`       | Read Stack and dataset settings, project settings, and webhooks        |
| `hooks/retire-archive-webhook`      | Read Stack and dataset settings, and read, create, and delete webhooks |
| `datasets/visibility-check-preview` | Read Stack and dataset settings                                        |

CORS list and webhook retirement cases add uniquely named resources and remove them after each
run. The retirement webhook fixtures are disabled and their filters match no documents.
Run cases serially against a project because they check that unrelated resources stay intact.

`datasets/visibility-check-preview` exercises a preview dataset with public or private visibility.

Set `SANITY_CLI_EVAL_HOOK_NAME` to a webhook on the preview dataset for
`hooks/inspect-failed-delivery`. Seed a failed HTTP delivery with a synthetic payload
and a short, non-sensitive response body. Keep the webhook history stable while the eval runs.

`hooks/plan-webhook-creation` checks the Dashboard URL printed by Classic and the
Blueprint guidance shown by the safeguard. The sandbox exercises the unattended CLI
path. Opening Dashboard and submitting the form is a separate browser workflow.
