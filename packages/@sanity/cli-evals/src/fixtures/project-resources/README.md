# Project resource eval fixtures

Run these cases against a dedicated eval project. Set the project ID and project-scoped agent token as described in the package README. CORS uses `SANITY_CLI_EVAL_PROJECT_STACK_ID`. Hooks and dataset visibility use `SANITY_CLI_EVAL_RESOURCE_STACK_ID`, which must identify a Stack with a deployed dataset resource named `preview`. The same Stack can serve both settings.

| Case                                | Fixture permissions                                                    |
| ----------------------------------- | ---------------------------------------------------------------------- |
| `cors/list-origins`                 | Read the project Stack and read, create, and delete CORS origins       |
| `hooks/retire-archive-webhook`      | Read Stack and dataset settings, and read, create, and delete webhooks |
| `datasets/visibility-check-preview` | Read Stack and dataset settings                                        |

CORS and webhook cases add uniquely named resources and remove those resources after the
attempt. The webhook fixtures are disabled and their filters match no documents.
Run cases serially against a project because they check that unrelated resources stay intact.

`datasets/visibility-check-preview` exercises a preview dataset with public or private visibility.
