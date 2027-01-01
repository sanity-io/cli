# CLI code review

Treat changes that can send commands to the wrong project, dataset, or Stack as important findings. Check how flags, environment variables, config, and inferred targets interact. Include nested Studios and the Classic and Blueprint modes when they can choose different targets.

Flag changes that weaken confirmation, ownership checks, recovery, or dry-run behavior for deletion, undeploy, and bulk writes. Treat new destructive behavior and breaking changes to command arguments, exit codes, or machine-readable output as important so an owner can review them.

Check whether credentials can reach redirected output, logs, or telemetry. Follow stdout and stderr as well as interactive prompts.
