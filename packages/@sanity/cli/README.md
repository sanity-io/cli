# @sanity/cli

Code for sanity cli

<!-- toc -->

- [@sanity/cli](#sanitycli)
- [Commands](#commands)

<!-- tocstop -->

# Commands

  <!-- commands -->

- [`sanity api ENDPOINT`](#sanity-api-endpoint)
- [`sanity assets upload`](#sanity-assets-upload)
- [`sanity backups disable [DATASET]`](#sanity-backups-disable-dataset)
- [`sanity backups download [DATASET]`](#sanity-backups-download-dataset)
- [`sanity backups enable [DATASET]`](#sanity-backups-enable-dataset)
- [`sanity backups list [DATASET]`](#sanity-backups-list-dataset)
- [`sanity blueprints add TYPE`](#sanity-blueprints-add-type)
- [`sanity blueprints config`](#sanity-blueprints-config)
- [`sanity blueprints deploy`](#sanity-blueprints-deploy)
- [`sanity blueprints destroy`](#sanity-blueprints-destroy)
- [`sanity blueprints doctor`](#sanity-blueprints-doctor)
- [`sanity blueprints info`](#sanity-blueprints-info)
- [`sanity blueprints init [DIR]`](#sanity-blueprints-init-dir)
- [`sanity blueprints logs`](#sanity-blueprints-logs)
- [`sanity blueprints mint-deploy-token`](#sanity-blueprints-mint-deploy-token)
- [`sanity blueprints plan`](#sanity-blueprints-plan)
- [`sanity blueprints promote`](#sanity-blueprints-promote)
- [`sanity blueprints stacks`](#sanity-blueprints-stacks)
- [`sanity build [OUTPUTDIR]`](#sanity-build-outputdir)
- [`sanity codemod [CODEMODNAME]`](#sanity-codemod-codemodname)
- [`sanity context build KNOWLEDGEBASEID`](#sanity-context-build-knowledgebaseid)
- [`sanity context create`](#sanity-context-create)
- [`sanity context delete KNOWLEDGEBASEID`](#sanity-context-delete-knowledgebaseid)
- [`sanity context documents content KNOWLEDGEBASEID DOCUMENTID`](#sanity-context-documents-content-knowledgebaseid-documentid)
- [`sanity context documents delete KNOWLEDGEBASEID DOCUMENTID`](#sanity-context-documents-delete-knowledgebaseid-documentid)
- [`sanity context documents edit KNOWLEDGEBASEID DOCUMENTID`](#sanity-context-documents-edit-knowledgebaseid-documentid)
- [`sanity context documents get KNOWLEDGEBASEID DOCUMENTID`](#sanity-context-documents-get-knowledgebaseid-documentid)
- [`sanity context documents list KNOWLEDGEBASEID`](#sanity-context-documents-list-knowledgebaseid)
- [`sanity context entries get KNOWLEDGEBASEID PATH`](#sanity-context-entries-get-knowledgebaseid-path)
- [`sanity context entries list KNOWLEDGEBASEID`](#sanity-context-entries-list-knowledgebaseid)
- [`sanity context entries rebuild KNOWLEDGEBASEID ENTRYPATH`](#sanity-context-entries-rebuild-knowledgebaseid-entrypath)
- [`sanity context get KNOWLEDGEBASEID`](#sanity-context-get-knowledgebaseid)
- [`sanity context instructions create KNOWLEDGEBASEID`](#sanity-context-instructions-create-knowledgebaseid)
- [`sanity context instructions delete KNOWLEDGEBASEID INSTRUCTIONID`](#sanity-context-instructions-delete-knowledgebaseid-instructionid)
- [`sanity context instructions edit KNOWLEDGEBASEID INSTRUCTIONID`](#sanity-context-instructions-edit-knowledgebaseid-instructionid)
- [`sanity context issues apply KNOWLEDGEBASEID ISSUEIDS`](#sanity-context-issues-apply-knowledgebaseid-issueids)
- [`sanity context issues dismiss KNOWLEDGEBASEID ISSUEID`](#sanity-context-issues-dismiss-knowledgebaseid-issueid)
- [`sanity context issues get KNOWLEDGEBASEID ISSUEID`](#sanity-context-issues-get-knowledgebaseid-issueid)
- [`sanity context issues list KNOWLEDGEBASEID`](#sanity-context-issues-list-knowledgebaseid)
- [`sanity context issues reopen KNOWLEDGEBASEID ISSUEID`](#sanity-context-issues-reopen-knowledgebaseid-issueid)
- [`sanity context issues resolve KNOWLEDGEBASEID ISSUEID`](#sanity-context-issues-resolve-knowledgebaseid-issueid)
- [`sanity context jobs get KNOWLEDGEBASEID JOBID`](#sanity-context-jobs-get-knowledgebaseid-jobid)
- [`sanity context list`](#sanity-context-list)
- [`sanity context mcp create NAME`](#sanity-context-mcp-create-name)
- [`sanity context mcp delete NAME`](#sanity-context-mcp-delete-name)
- [`sanity context mcp get NAME`](#sanity-context-mcp-get-name)
- [`sanity context mcp initial-context MCPENDPOINT`](#sanity-context-mcp-initial-context-mcpendpoint)
- [`sanity context mcp list`](#sanity-context-mcp-list)
- [`sanity context mcp status NAME`](#sanity-context-mcp-status-name)
- [`sanity context mcp update NAME`](#sanity-context-mcp-update-name)
- [`sanity context query QUERY`](#sanity-context-query-query)
- [`sanity context sources create KNOWLEDGEBASEID`](#sanity-context-sources-create-knowledgebaseid)
- [`sanity context sources delete KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-delete-knowledgebaseid-sourceid)
- [`sanity context sources edit KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-edit-knowledgebaseid-sourceid)
- [`sanity context sources get KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-get-knowledgebaseid-sourceid)
- [`sanity context sources list KNOWLEDGEBASEID`](#sanity-context-sources-list-knowledgebaseid)
- [`sanity context sources sync KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-sync-knowledgebaseid-sourceid)
- [`sanity context sources syncs confirm KNOWLEDGEBASEID SOURCEID SYNCID`](#sanity-context-sources-syncs-confirm-knowledgebaseid-sourceid-syncid)
- [`sanity context sources syncs discard KNOWLEDGEBASEID SOURCEID SYNCID`](#sanity-context-sources-syncs-discard-knowledgebaseid-sourceid-syncid)
- [`sanity context sources syncs get KNOWLEDGEBASEID SOURCEID SYNCID`](#sanity-context-sources-syncs-get-knowledgebaseid-sourceid-syncid)
- [`sanity context sources syncs list KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-syncs-list-knowledgebaseid-sourceid)
- [`sanity context sources upload KNOWLEDGEBASEID SOURCEID`](#sanity-context-sources-upload-knowledgebaseid-sourceid)
- [`sanity context sync KNOWLEDGEBASEID`](#sanity-context-sync-knowledgebaseid)
- [`sanity context update KNOWLEDGEBASEID`](#sanity-context-update-knowledgebaseid)
- [`sanity cors add ORIGIN`](#sanity-cors-add-origin)
- [`sanity cors delete [ORIGIN]`](#sanity-cors-delete-origin)
- [`sanity cors list`](#sanity-cors-list)
- [`sanity datasets alias create [ALIASNAME] [TARGETDATASET]`](#sanity-datasets-alias-create-aliasname-targetdataset)
- [`sanity datasets alias delete ALIASNAME`](#sanity-datasets-alias-delete-aliasname)
- [`sanity datasets alias link [ALIASNAME] [TARGETDATASET]`](#sanity-datasets-alias-link-aliasname-targetdataset)
- [`sanity datasets alias unlink [ALIASNAME]`](#sanity-datasets-alias-unlink-aliasname)
- [`sanity datasets copy [SOURCE] [TARGET]`](#sanity-datasets-copy-source-target)
- [`sanity datasets create [NAME]`](#sanity-datasets-create-name)
- [`sanity datasets delete DATASETNAME`](#sanity-datasets-delete-datasetname)
- [`sanity datasets embeddings disable [DATASET]`](#sanity-datasets-embeddings-disable-dataset)
- [`sanity datasets embeddings enable [DATASET]`](#sanity-datasets-embeddings-enable-dataset)
- [`sanity datasets embeddings status [DATASET]`](#sanity-datasets-embeddings-status-dataset)
- [`sanity datasets export [NAME] [DESTINATION]`](#sanity-datasets-export-name-destination)
- [`sanity datasets import SOURCE [TARGETDATASET]`](#sanity-datasets-import-source-targetdataset)
- [`sanity datasets list`](#sanity-datasets-list)
- [`sanity datasets visibility get DATASET`](#sanity-datasets-visibility-get-dataset)
- [`sanity datasets visibility set DATASET MODE`](#sanity-datasets-visibility-set-dataset-mode)
- [`sanity debug`](#sanity-debug)
- [`sanity deploy [SOURCEDIR]`](#sanity-deploy-sourcedir)
- [`sanity dev`](#sanity-dev)
- [`sanity docs browse`](#sanity-docs-browse)
- [`sanity docs read PATH`](#sanity-docs-read-path)
- [`sanity docs search QUERY`](#sanity-docs-search-query)
- [`sanity doctor [CHECKS]`](#sanity-doctor-checks)
- [`sanity documents create [FILE]`](#sanity-documents-create-file)
- [`sanity documents delete ID [IDS]`](#sanity-documents-delete-id-ids)
- [`sanity documents get DOCUMENTID`](#sanity-documents-get-documentid)
- [`sanity documents query QUERY`](#sanity-documents-query-query)
- [`sanity documents validate`](#sanity-documents-validate)
- [`sanity exec SCRIPT`](#sanity-exec-script)
- [`sanity functions add`](#sanity-functions-add)
- [`sanity functions dev`](#sanity-functions-dev)
- [`sanity functions env add NAME KEY VALUE`](#sanity-functions-env-add-name-key-value)
- [`sanity functions env list NAME`](#sanity-functions-env-list-name)
- [`sanity functions env remove NAME KEY`](#sanity-functions-env-remove-name-key)
- [`sanity functions logs [NAME]`](#sanity-functions-logs-name)
- [`sanity functions test [NAME]`](#sanity-functions-test-name)
- [`sanity graphql deploy`](#sanity-graphql-deploy)
- [`sanity graphql list`](#sanity-graphql-list)
- [`sanity graphql undeploy`](#sanity-graphql-undeploy)
- [`sanity help [COMMAND]`](#sanity-help-command)
- [`sanity hooks attempt ATTEMPTID`](#sanity-hooks-attempt-attemptid)
- [`sanity hooks create`](#sanity-hooks-create)
- [`sanity hooks delete [NAME]`](#sanity-hooks-delete-name)
- [`sanity hooks list`](#sanity-hooks-list)
- [`sanity hooks logs [NAME]`](#sanity-hooks-logs-name)
- [`sanity init [flags]`](#sanity-init-flags)
- [`sanity install [PACKAGES]`](#sanity-install-packages)
- [`sanity learn`](#sanity-learn)
- [`sanity login`](#sanity-login)
- [`sanity logout`](#sanity-logout)
- [`sanity manage`](#sanity-manage)
- [`sanity manifest extract`](#sanity-manifest-extract)
- [`sanity mcp configure`](#sanity-mcp-configure)
- [`sanity media create-aspect`](#sanity-media-create-aspect)
- [`sanity media delete-aspect ASPECTNAME`](#sanity-media-delete-aspect-aspectname)
- [`sanity media deploy-aspect [ASPECTNAME]`](#sanity-media-deploy-aspect-aspectname)
- [`sanity media export [DESTINATION]`](#sanity-media-export-destination)
- [`sanity media import SOURCE`](#sanity-media-import-source)
- [`sanity migrations create [TITLE]`](#sanity-migrations-create-title)
- [`sanity migrations list`](#sanity-migrations-list)
- [`sanity migrations run [ID]`](#sanity-migrations-run-id)
- [`sanity new [PROJECTNAME]`](#sanity-new-projectname)
- [`sanity openapi get SLUG`](#sanity-openapi-get-slug)
- [`sanity openapi list`](#sanity-openapi-list)
- [`sanity organizations create`](#sanity-organizations-create)
- [`sanity organizations delete ORGANIZATIONID`](#sanity-organizations-delete-organizationid)
- [`sanity organizations get ORGANIZATIONID`](#sanity-organizations-get-organizationid)
- [`sanity organizations list`](#sanity-organizations-list)
- [`sanity organizations update ORGANIZATIONID`](#sanity-organizations-update-organizationid)
- [`sanity preview [OUTPUTDIR]`](#sanity-preview-outputdir)
- [`sanity projects create [PROJECTNAME]`](#sanity-projects-create-projectname)
- [`sanity projects list`](#sanity-projects-list)
- [`sanity projects unclaimed`](#sanity-projects-unclaimed)
- [`sanity schemas delete`](#sanity-schemas-delete)
- [`sanity schemas deploy`](#sanity-schemas-deploy)
- [`sanity schemas extract`](#sanity-schemas-extract)
- [`sanity schemas list`](#sanity-schemas-list)
- [`sanity schemas validate`](#sanity-schemas-validate)
- [`sanity skills install`](#sanity-skills-install)
- [`sanity telemetry disable`](#sanity-telemetry-disable)
- [`sanity telemetry enable`](#sanity-telemetry-enable)
- [`sanity telemetry status`](#sanity-telemetry-status)
- [`sanity tokens create [LABEL]`](#sanity-tokens-create-label)
- [`sanity tokens delete [TOKENID]`](#sanity-tokens-delete-tokenid)
- [`sanity tokens list`](#sanity-tokens-list)
- [`sanity tokens rotate`](#sanity-tokens-rotate)
- [`sanity typegen generate`](#sanity-typegen-generate)
- [`sanity undeploy [APPID]`](#sanity-undeploy-appid)
- [`sanity users invite [EMAIL]`](#sanity-users-invite-email)
- [`sanity users list`](#sanity-users-list)
- [`sanity versions`](#sanity-versions)
- [`sanity whoami`](#sanity-whoami)
- [`sanity workflows abort INSTANCEID`](#sanity-workflows-abort-instanceid)
- [`sanity workflows blueprints generate`](#sanity-workflows-blueprints-generate)
- [`sanity workflows codemod packages [PATH]`](#sanity-workflows-codemod-packages-path)
- [`sanity workflows definitions delete NAME`](#sanity-workflows-definitions-delete-name)
- [`sanity workflows definitions diff NAME`](#sanity-workflows-definitions-diff-name)
- [`sanity workflows definitions list`](#sanity-workflows-definitions-list)
- [`sanity workflows definitions show NAME`](#sanity-workflows-definitions-show-name)
- [`sanity workflows definitions validate FILE`](#sanity-workflows-definitions-validate-file)
- [`sanity workflows deploy`](#sanity-workflows-deploy)
- [`sanity workflows diagnose INSTANCEID`](#sanity-workflows-diagnose-instanceid)
- [`sanity workflows fire-action INSTANCEID`](#sanity-workflows-fire-action-instanceid)
- [`sanity workflows list`](#sanity-workflows-list)
- [`sanity workflows nuke`](#sanity-workflows-nuke)
- [`sanity workflows reset-activity INSTANCEID ACTIVITY`](#sanity-workflows-reset-activity-instanceid-activity)
- [`sanity workflows show INSTANCEID`](#sanity-workflows-show-instanceid)
- [`sanity workflows start NAME`](#sanity-workflows-start-name)
- [`sanity workflows tail INSTANCEID`](#sanity-workflows-tail-instanceid)
- [`sanity workflows whoami`](#sanity-workflows-whoami)

## `sanity api ENDPOINT`

Make an authenticated HTTP request to a Sanity API

```
USAGE
  $ sanity api ENDPOINT [-p <id>] [-d <name>] [--api-version <version>] [--global | --project-hosted] [-H
    <key:value>...] [-i] [--input <file> | -F <key=value>... | -f <key=value>...] [-X <method>] [--pretty] [-t <token> |
    --anonymous]

ARGUMENTS
  ENDPOINT  API path (eg "projects" or "data/query/{dataset}"), optionally with placeholders, or a full
            https://*.api.sanity.io URL

FLAGS
  -F, --field=<key=value>...      Add a typed parameter (key=value): true/false/null and numbers are converted, @file
                                  reads the value from a file, @- from stdin
  -H, --header=<key:value>...     Add an HTTP request header (key: value)
  -X, --method=<method>           HTTP method to use (default GET, or POST when fields or --input are provided)
  -f, --raw-field=<key=value>...  Add a string parameter (key=value)
  -i, --include                   Include the HTTP response status and headers in the output
  -t, --token=<token>             API token to authenticate with, instead of the logged-in user token
      --anonymous                 Send the request without an authorization token
      --api-version=<version>     API version to use (eg v2025-02-19). Defaults to a version embedded in the endpoint
                                  path, or the version from the matching OpenAPI spec
      --global                    Force the request to the global API host (api.sanity.io)
      --input=<file>              Read the raw request body from a file (use "-" for stdin). Sent without a default
                                  Content-Type - provide one with -H when the API requires it
      --pretty                    Colorize JSON output
      --project-hosted            Force the request to the project API host (<projectId>.api.sanity.io)

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset for {dataset} placeholders (overrides CLI configuration)
  -p, --project=<id>    Project ID for {projectId} placeholders and project-hosted APIs (overrides CLI configuration)

DESCRIPTION
  Make an authenticated HTTP request to a Sanity API

  The endpoint argument is an API path as documented in the published OpenAPI
  specifications - list them with "sanity openapi list" and inspect one with
  "sanity openapi get <slug>". Paths can be copied verbatim from the specs:
  {projectId} and {dataset} placeholders are filled in from flags or the CLI
  configuration, and the API host (api.sanity.io or <projectId>.api.sanity.io)
  is chosen based on the specs' routing information.

  The default request method is GET, or POST when fields or --input are
  provided. For GET/HEAD requests, fields are sent as query parameters;
  otherwise they are combined into a JSON request body sent with
  "Content-Type: application/json". Raw --input bodies are sent without a
  default Content-Type - provide one with -H when the API requires it. The
  response body is written to stdout.

  Requests are authenticated with the token from "sanity login". To use a
  specific token instead - for example in CI or when the CLI is not logged in
  - pass --token or set the SANITY_AUTH_TOKEN environment variable. Pass
  --anonymous to send no token at all.

EXAMPLES
  Get the current user

    $ sanity api users/me

  Get the current project (placeholder filled from CLI config)

    $ sanity api projects/{projectId}

  Run a GROQ query against the project host

    $ sanity api 'data/query/{dataset}' -f query='*[_type == "movie"][0..2]'

  Send a JSON body built from typed fields

    $ sanity api projects/{projectId} -X PATCH -F displayName="My project"

  Send a raw request body from stdin

    echo '{"mutations": []}' | sanity api 'data/mutate/{dataset}' --input - -H 'Content-Type: application/json'

  Include the response status and headers, pinning the API version

    $ sanity api jobs/123 --include --api-version v2025-02-19

  Authenticate with a specific token instead of the logged-in session

    SANITY_AUTH_TOKEN=<token> sanity api users/me
```

## `sanity assets upload`

Upload one image or file to a Sanity dataset, from a local path or a URL, and print the asset document as JSON

```
USAGE
  $ sanity assets upload [-p <id>] [-d <name>] [--content-type <mime-type>] [--file <path>] [--filename <filename>]
    [--from-url <url>] [--type image|file]

FLAGS
  --content-type=<mime-type>  MIME type of the asset, such as image/png or application/pdf. Only applies to --file
  --file=<path>               Path to the local file to upload
  --filename=<filename>       Original filename stored on the asset document. Defaults to the local filename when using
                              --file
  --from-url=<url>            https URL for Sanity to fetch the asset from, instead of uploading a local file. Must be
                              reachable from the public internet without authentication
  --type=<option>             [default: image] Asset type to create
                              <options: image|file>

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to upload the asset to (overrides CLI configuration)
  -p, --project=<id>    Project ID to upload the asset to (overrides CLI configuration)

DESCRIPTION
  Upload one image or file to a Sanity dataset, from a local path or a URL, and print the asset document as JSON

EXAMPLES
  Upload an image using the configured project

    $ sanity assets upload --file ./hero.png --type image --dataset production

  Upload a file with explicit project, dataset, and MIME type

    $ sanity assets upload --file ./brief.pdf --type file --content-type application/pdf --project abc123 --dataset \
      production

  Have Sanity fetch an image from a public URL

    $ sanity assets upload --from-url 'https://example.com/hero.png' --type image --dataset production
```

## `sanity backups disable [DATASET]`

Disable backup for a dataset

```
USAGE
  $ sanity backups disable [DATASET] [-p <id>]

ARGUMENTS
  [DATASET]  Dataset name to disable backup for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to disable backups for (overrides CLI configuration)

DESCRIPTION
  Disable backup for a dataset

EXAMPLES
  Interactively disable backup for a dataset

    $ sanity backups disable

  Disable backup for the production dataset

    $ sanity backups disable production
```

## `sanity backups download [DATASET]`

Download a dataset backup to a local file

```
USAGE
  $ sanity backups download [DATASET] [-p <id>] [--backup-id <value>] [--concurrency <value>] [--out <value>]
    [--overwrite]

ARGUMENTS
  [DATASET]  Dataset name to download backup from

FLAGS
  --backup-id=<value>    The backup ID to download
  --concurrency=<value>  [default: 10] Concurrent number of backup item downloads (max: 24)
  --out=<value>          The file or directory path the backup should download to
  --overwrite            Allows overwriting of existing backup file

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to download backup from (overrides CLI configuration)

DESCRIPTION
  Download a dataset backup to a local file

EXAMPLES
  Interactively download a backup

    $ sanity backups download

  Download a specific backup for the production dataset

    $ sanity backups download production --backup-id 2024-01-01-backup-1

  Download backup to a specific file

    $ sanity backups download production --backup-id 2024-01-01-backup-2 --out /path/to/file

  Download backup and overwrite existing file

    $ sanity backups download production --backup-id 2024-01-01-backup-3 --out /path/to/file --overwrite
```

## `sanity backups enable [DATASET]`

Enable backup for a dataset

```
USAGE
  $ sanity backups enable [DATASET] [-p <id>]

ARGUMENTS
  [DATASET]  Dataset name to enable backup for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to enable backups for (overrides CLI configuration)

DESCRIPTION
  Enable backup for a dataset

EXAMPLES
  Interactively enable backup for a dataset

    $ sanity backups enable

  Enable backup for the production dataset

    $ sanity backups enable production
```

## `sanity backups list [DATASET]`

List available backups for a dataset

```
USAGE
  $ sanity backups list [DATASET] [-p <id>] [--after <value>] [--before <value>] [-l <value>]

ARGUMENTS
  [DATASET]  Dataset name to list backups for

FLAGS
  -l, --limit=<value>   [default: 30] Maximum number of backups returned
      --after=<value>   Only return backups after this date (inclusive, YYYY-MM-DD format)
      --before=<value>  Only return backups before this date (exclusive, YYYY-MM-DD format)

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list backups for (overrides CLI configuration)

DESCRIPTION
  List available backups for a dataset

EXAMPLES
  List backups for a dataset interactively

    $ sanity backups list

  List backups for the production dataset

    $ sanity backups list production

  List up to 50 backups for the production dataset

    $ sanity backups list production --limit 50

  List up to 10 backups created after 2024-01-31

    $ sanity backups list production --after 2024-01-31 --limit 10
```

## `sanity blueprints add TYPE`

[deprecated] Use "functions add" instead

```
USAGE
  $ sanity blueprints add TYPE [--json] [--example <value> | -n <value> | --fn-type
    document-publish|document-create|document-delete|document-update|media-library-asset-create|media-library-asset-dele
    te|media-library-asset-update|pub-sub|scheduled-function|sync-tag-invalidate|durable-function... | --language ts|js
    | --javascript | --fn-helpers | --fn-installer skip|npm|pnpm|yarn] [-i | ]

ARGUMENTS
  TYPE  (function) Type of resource to add (only "function" is supported)

FLAGS
  -i, --install                Shortcut for --fn-installer npm
  -n, --name=<value>           Name of the resource to add
      --example=<value>        Example to use for the function resource. Discover examples at
                               https://www.sanity.io/exchange/type=recipes/by=sanity
      --[no-]fn-helpers        Add helpers to the new function
      --fn-installer=<option>  Which package manager to use when installing the @sanity/functions helpers
                               <options: skip|npm|pnpm|yarn>
      --fn-type=<option>...    Document change event(s) that should trigger the function; you can specify multiple
                               events by specifying this flag multiple times.
                               <options: document-publish|document-create|document-delete|document-update|media-library-
                               asset-create|media-library-asset-delete|media-library-asset-update|pub-sub|scheduled-func
                               tion|sync-tag-invalidate|durable-function>
      --javascript             Use JavaScript instead of TypeScript
      --json                   Format output as json
      --language=<option>      [default: ts] Language of the new function
                               <options: ts|js>

DESCRIPTION
  [deprecated] Use "functions add" instead

  This command is deprecated. Use "functions add" instead.

  Equivalent usage:
  $ sanity functions add
  $ sanity functions add --name my-function --type document-create

EXAMPLES
  $ sanity blueprints add function

  $ sanity blueprints add function --helpers

  $ sanity blueprints add function --name my-function

  $ sanity blueprints add function --name my-function --fn-type document-create

  $ sanity blueprints add function --name my-function --fn-type document-create --fn-type document-update --lang js
```

## `sanity blueprints config`

View or edit the local Blueprint configuration

```
USAGE
  $ sanity blueprints config [--json] [--stack <value> -e] [--project-id <value> ] [--organization-id <value> ]

FLAGS
  -e, --edit                     Modify the configuration interactively, or directly when combined with ID flags.
      --json                     Format output as json
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
      --stack=<value>            Stack name or ID to set in the configuration. Requires --edit flag

DESCRIPTION
  View or edit the local Blueprint configuration

  Manages the local Blueprint configuration, which links your Blueprint to a Sanity project and Stack.

  Without flags, displays the current configuration. Use --edit to interactively modify settings, or combine --edit with
  ID flags to update values directly (useful for scripting and automation).

  If you need to switch your Blueprint to a different Stack, use --edit --stack.

EXAMPLES
  $ sanity blueprints config

  $ sanity blueprints config --edit

  $ sanity blueprints config --edit --project-id <projectId>

  $ sanity blueprints config --edit --project-id <projectId> --stack <name-or-id>
```

## `sanity blueprints deploy`

Deploy the local Blueprint to the remote Stack

```
USAGE
  $ sanity blueprints deploy [--json] [--stack <value>] [--project-id <value> | --organization-id <value>] [-m <value>]
    [--no-wait] [--new-stack-name <value>]

FLAGS
  -m, --message=<value>          Message describing the deployment (e.g. reason for change)
      --json                     Format output as json
      --new-stack-name=<value>   Set a new name for the Stack
      --no-wait                  Do not wait for Stack deployment to complete
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
      --stack=<value>            Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Deploy the local Blueprint to the remote Stack

  Applies your local Blueprint to the remote Stack, creating, updating, or removing resources as needed. This is the
  primary command for applying infrastructure changes.

  Before deploying, run 'blueprints plan' to preview changes. After deployment, use 'blueprints info' to verify Stack
  status or 'blueprints logs' to monitor activity.

  Use --no-wait to queue the deployment and return immediately without waiting for completion.

  Use --fn-installer to force which package manager to use when deploying functions.

  Set SANITY_ASSET_TIMEOUT (seconds) to override the 180-second timeout for processing resource assets.

  Set SANITY_ASSET_CONCURRENCY to override how many resource assets are processed at once (default 4).

  Exit codes: 0 deployed, 2 deployment failed, 75 deployment accepted but completion could not be confirmed (rerun
  'blueprints info' to check).

EXAMPLES
  $ sanity blueprints deploy

  $ sanity blueprints deploy --message "Enable staging dataset"

  $ sanity blueprints deploy --no-wait

  $ sanity blueprints deploy --fn-installer npm

  $ sanity blueprints deploy --stack <name-or-id>

  $ sanity blueprints deploy --organization-id <orgId> --stack <name-or-id>

  $ sanity blueprints deploy --new-stack-name <new-name>
```

## `sanity blueprints destroy`

Destroy a remote Stack deployment and its resources

```
USAGE
  $ sanity blueprints destroy [--json] [--project-id <value> --stack <value> -f] [--organization-id <value>  ]
    [--no-wait]

FLAGS
  -f, --force                    Force Stack destruction (skip confirmation)
      --json                     Format output as json
      --no-wait                  Do not wait for Stack destruction to complete
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
      --stack=<value>            Stack name or ID to destroy (defaults to the locally configured Stack)

DESCRIPTION
  Destroy a remote Stack deployment and its resources

  Permanently removes the remote Stack and all its provisioned resources. Your Blueprint manifest and resource files
  remain intact; "stackId" is unset in your local config once destruction completes (or immediately with --no-wait).

  This is a destructive operation. You will be prompted to confirm unless --force is specified.

  Use this to clean up test environments or decommission a Stack you no longer need.

  Exit codes: 0 destroyed, 2 destruction failed, 75 destruction accepted but completion could not be confirmed (rerun
  'blueprints info' to check).

EXAMPLES
  $ sanity blueprints destroy

  $ sanity blueprints destroy --stack <name-or-id> --project-id <projectId> --force --no-wait
```

## `sanity blueprints doctor`

Diagnose potential issues with local Blueprint and remote Stack configuration

```
USAGE
  $ sanity blueprints doctor [--json] [-p <value>] [--fix]

FLAGS
  -p, --path=<value>  [env: SANITY_BLUEPRINT_PATH] Path to a Blueprint file or directory containing one
      --fix           Interactively fix configuration issues
      --json          Format output as json

DESCRIPTION
  Diagnose potential issues with local Blueprint and remote Stack configuration

  Analyzes your local Blueprint and remote Stack configuration for common issues, such as missing authentication,
  invalid project references, or misconfigured resources.

  Run this command when encountering errors with other Blueprint commands. Use --fix to interactively resolve detected
  issues.

  Supports --json for programmatic consumption of diagnostic results.

EXAMPLES
  $ sanity blueprints doctor

  $ sanity blueprints doctor --fix
```

## `sanity blueprints info`

Display the status and resources of the remote Stack deployment

```
USAGE
  $ sanity blueprints info [--json] [-v] [--stack <value>] [--project-id <value> | --organization-id <value>]

FLAGS
  -v, --verbose                  Show resource and external IDs
      --json                     Format output as json
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
      --stack=<value>            Stack name or ID

DESCRIPTION
  Display the status and resources of the remote Stack deployment

  Displays the current state and metadata of your remote Stack deployment, including deployed resources, status, and
  configuration.

  Use this command to verify a deployment succeeded, check what resources are live, or confirm which Stack your local
  Blueprint is connected to.

  Run 'blueprints stacks' to see all available Stacks in your project or organization.

EXAMPLES
  $ sanity blueprints info

  $ sanity blueprints info --stack <name-or-id>

  $ sanity blueprints info --project-id <id> --stack <name-or-id>

  $ sanity blueprints info --organization-id <orgId> --stack <name-or-id>
```

## `sanity blueprints init [DIR]`

Initialize a Blueprint and create a remote Stack

```
USAGE
  $ sanity blueprints init [DIR] [--json] [--dir <value>] [--example <value> | --blueprint-type json|js|ts |
    --stack-id <value> | --stack-name <value>] [--project-id <value> | --organization-id <value>]

ARGUMENTS
  [DIR]  Directory to create the local Blueprint in (defaults to the current directory)

FLAGS
  --blueprint-type=<option>  Blueprint manifest type to use for the local Blueprint
                             <options: json|js|ts>
  --dir=<value>              Directory to create the local Blueprint in
  --example=<value>          Example to use for the local Blueprint
  --json                     Format output as json
  --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
  --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
  --stack-id=<value>         Existing Stack ID used to scope local Blueprint
  --stack-name=<value>       Name to use for a new Stack provisioned during initialization

DESCRIPTION
  Initialize a Blueprint and create a remote Stack

  A Blueprint is your local infrastructure-as-code configuration that defines Sanity resources (datasets, functions,
  etc.). A Stack is the remote deployment target where your Blueprint is applied.

  This is typically the first command you run in a new project. It creates a local Blueprint manifest file
  (sanity.blueprint.ts, .js, or .json) and provisions a new remote Stack.
  Additionally, a Blueprint configuration file is created in .sanity/ containing the scope and Stack IDs. A .gitignore
  covering node_modules, .env, and Function build output is created or updated; the .sanity/ config itself is not
  ignored.

  After initialization, use 'blueprints plan' to preview changes, then 'blueprints deploy' to apply them.

  Running without a directory prompts to confirm the current directory. Run 'blueprints init .' to initialize in the
  current directory without a prompt.

EXAMPLES
  $ sanity blueprints init

  $ sanity blueprints init .

  $ sanity blueprints init [directory]

  $ sanity blueprints init --blueprint-type <json|js|ts>

  $ sanity blueprints init --organization-id <organizationId>

  $ sanity blueprints init --project-id <projectId>

  $ sanity blueprints init --stack-name <newStackName>

  $ sanity blueprints init --stack-id <existingStackId>

  $ sanity blueprints init new-stack --type <json|js|ts> --org <organizationId> --name <newStackName>

  $ sanity blueprints init old-stack --type <json|js|ts> --project-id <projectId> --stack-id <existingStackId>
```

## `sanity blueprints logs`

Display logs for the current Blueprint's Stack deployment

```
USAGE
  $ sanity blueprints logs [--stack <value>] [--project-id <value> | --organization-id <value>] [-l <value> | [-w |
    --json]] [--since <value> | ] [--before <value> | ]

FLAGS
  -l, --limit=<value>            Maximum number of log entries to retrieve (1-500)
  -w, --watch                    Watch for new Stack logs
      --before=<value>           Only show logs before this ISO 8601 timestamp
      --json                     Format output as json
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
      --since=<value>            Only show logs after this ISO 8601 timestamp
      --stack=<value>            Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Display logs for the current Blueprint's Stack deployment

  Retrieves Stack deployment logs, useful for debugging and monitoring deployment activity.

  Use --watch (-w) to tail logs in real-time.

  Use --limit, --since, or --before to narrow the result set when not watching.

  If you're not seeing expected logs, verify your Stack is deployed with 'blueprints info'.

EXAMPLES
  $ sanity blueprints logs

  $ sanity blueprints logs --watch

  $ sanity blueprints logs --stack <name-or-id>

  $ sanity blueprints logs --limit 500

  $ sanity blueprints logs --since 2026-05-01T00:00:00Z

  $ sanity blueprints logs --before 2026-05-01T00:00:00Z
```

## `sanity blueprints mint-deploy-token`

Create a robot API token for deploying Blueprints from CI/CD

```
USAGE
  $ sanity blueprints mint-deploy-token [--project-id <value> | --organization-id <value>] [--label <value>] [-P |
  --json]

FLAGS
  -P, --print                    Print only the raw token to stdout (suitable for shell substitution)
      --json                     Format output as json
      --label=<value>            Human-readable label for the robot. Defaults to a generated value.
      --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>       Sanity project ID used to scope Blueprint and Stack

DESCRIPTION
  Create a robot API token for deploying Blueprints from CI/CD

  Mints a long-lived robot token with the role required to plan, deploy, and destroy Blueprints in this project or
  organization.

  By default the command runs interactively and asks how you want to receive the token (clipboard, print, or exit). Use
  --print to emit only the raw token for shell pipelines, or --json for full API output.

  The minted token is also visible in your Sanity Manage UI under Robots, where it can be revoked.

EXAMPLES
  $ sanity blueprints mint-deploy-token

  $ sanity blueprints mint-deploy-token --label "ci-deploy"

  $ sanity blueprints mint-deploy-token --print

  export SANITY_AUTH_TOKEN=$(sanity blueprints mint-deploy-token --print)

  $ sanity blueprints mint-deploy-token --json

  $ sanity blueprints mint-deploy-token --project-id <projectId>

  $ sanity blueprints mint-deploy-token --organization-id <orgId>
```

## `sanity blueprints plan`

Preview changes that will be applied to the remote Stack

```
USAGE
  $ sanity blueprints plan [--json] [--stack <value>] [--project-id <value> | --organization-id <value>]

FLAGS
  --json                     Format output as json
  --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
  --project-id=<value>       Sanity project ID used to scope Blueprint and Stack
  --stack=<value>            Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Preview changes that will be applied to the remote Stack

  Use this command to preview what changes will be applied to your remote Stack before deploying. This is a safe,
  read-only operation—no resources are created, modified, or deleted.

  Run 'blueprints plan' after making local changes to your Blueprint manifest to verify the expected diff. When ready,
  run 'blueprints deploy' to apply changes.

EXAMPLES
  $ sanity blueprints plan

  $ sanity blueprints plan --stack <name-or-id>

  $ sanity blueprints plan --organization-id <orgId> --stack <name-or-id>
```

## `sanity blueprints promote`

Promote a Stack from project scope to organization scope

```
USAGE
  $ sanity blueprints promote [--json] [--stack <value>] [--project-id <value> | ] [--force] [--new-stack-name <value>]

FLAGS
  --force                   Skip confirmation prompt
  --json                    Format output as json
  --new-stack-name=<value>  Set a new name for the Stack while promoting
  --project-id=<value>      Sanity project ID used to scope Blueprint and Stack
  --stack=<value>           Stack name or ID to promote

DESCRIPTION
  Promote a Stack from project scope to organization scope

  Promotes a deployed Stack to organization scope, enabling management of org-level resources. Promotion cannot be
  reversed.

  Your local Blueprint configuration will be updated to reflect the new scope.

EXAMPLES
  $ sanity blueprints promote

  $ sanity blueprints promote --stack <name-or-id>

  $ sanity blueprints promote --project-id <projectId> --stack <name-or-id>

  $ sanity blueprints promote --new-stack-name <new-name>
```

## `sanity blueprints stacks`

List remote Stack deployments for your project or organization

```
USAGE
  $ sanity blueprints stacks [--json] [--project-id <value> | --organization-id <value> | --include-projects | --all]

FLAGS
  --all                      List Stacks from every organization and project you have access to
  --include-projects         Include Stacks from all projects within the organization. Requires --organization-id.
  --json                     Format output as json
  --organization-id=<value>  Sanity organization ID used to scope Blueprint and Stack
  --project-id=<value>       Sanity project ID used to scope Blueprint and Stack

DESCRIPTION
  List remote Stack deployments for your project or organization

  Shows all Stacks associated with a project or organization. By default, lists Stacks scoped to the local Blueprint.

  Use this to discover existing Stacks you can scope a local Blueprint to (using 'blueprints config --edit'), or to
  audit what's deployed across your project.

  Without a scope, prompts for an organization or project. Use --all to list Stacks across every organization and
  project you can access, or --include-projects with --organization-id for one organization and its projects.

EXAMPLES
  $ sanity blueprints stacks

  $ sanity blueprints stacks --all

  $ sanity blueprints stacks --project-id <projectId>

  $ sanity blueprints stacks --organization-id <organizationId>

  $ sanity blueprints stacks --organization-id <organizationId> --include-projects
```

## `sanity build [OUTPUTDIR]`

Build Sanity Studio into a static bundle

```
USAGE
  $ sanity build [OUTPUTDIR] [--auto-updates] [--minify] [--source-maps] [--stats] [-y] [--studio
    <resource-name>]

ARGUMENTS
  [OUTPUTDIR]  Output directory

FLAGS
  -y, --yes                     Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults
      --[no-]auto-updates       Enable/disable auto updates of studio versions
      --[no-]minify             Enable/disable minifying of built bundles
      --[no-]source-maps        Enable source maps for built bundles (increases size of bundle)
      --stats                   Show stats about the built bundles
      --studio=<resource-name>  Select a Studio by its Blueprint resource name

DESCRIPTION
  Build Sanity Studio into a static bundle

EXAMPLES
  $ sanity build

  $ sanity build --no-minify --source-maps
```

## `sanity codemod [CODEMODNAME]`

Updates Sanity Studio codebase with a code modification script

```
USAGE
  $ sanity codemod [CODEMODNAME] [--json] [--dry] [--extensions <value>] [--no-verify] [--option <value>...]

ARGUMENTS
  [CODEMODNAME]  Name of the codemod to run

FLAGS
  --dry                 Dry run (no changes are made to files)
  --extensions=<value>  Transform files with these file extensions (comma separated). Defaults to the codemod's own
                        list, or js,ts,tsx
  --no-verify           Skip verification steps before running codemod
  --option=<value>...   An answer for the codemod, as key=value, so it needs no prompt. Repeat it for several answers.
                        Run `sanity codemod` to see the answers each codemod takes

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Updates Sanity Studio codebase with a code modification script

EXAMPLES
  Show available code mods

    $ sanity codemod

  Run codemod to transform react-icons imports (dry run)

    $ sanity codemod reactIconsV3 --dry

  Print what a codemod would do, and the answers it needs, as JSON for an agent or script

    $ sanity codemod dashboard --dry --json
```

## `sanity context build KNOWLEDGEBASEID`

Start a knowledge base build

```
USAGE
  $ sanity context build KNOWLEDGEBASEID [--json] [--cancel | --watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --cancel  Cancel the running build instead of starting one
  --watch   Wait for the job to finish, exiting non-zero if it fails

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Start a knowledge base build

  Queues a build over the knowledge base's current sources and returns a job ID immediately. If a build is already
  running, the response returns that build's job ID instead of starting a second build. A draft can't be built: the
  request returns `409` with code `knowledgeBaseIsDraft`.

EXAMPLES
  Start a build and return the job ID

    $ sanity context build kb-abc123

  Start a build and wait for it to finish (non-zero exit on failure)

    $ sanity context build kb-abc123 --watch

  Cancel the running build, if any

    $ sanity context build kb-abc123 --cancel
```

## `sanity context create`

Create a knowledge base

```
USAGE
  $ sanity context create [--json] [--title <value>] [--description <value>] [--draft] [--organization <id>]

FLAGS
  --description=<value>  A short description of what the knowledge base covers. Required unless `draft` is `true`.
  --[no-]draft           Whether to create the knowledge base as a draft. You can add sources to a draft, and they sync
                         right away, but you can't build it, and the list leaves it out unless you set `includeDrafts`
                         to `true`. A draft counts toward your plan's knowledge base limit. To finish it, update it with
                         `draft` set to `false`.
  --title=<value>        The knowledge base's title. Required unless `draft` is `true`.

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization ID (overrides CLI configuration)

DESCRIPTION
  Create a knowledge base

  Creates a knowledge base in your organization. To add content to it, add a source. Set `draft` to `true` to create a
  draft, which needs no title or description until you finish it. If your organization's Context document store can't be
  used, the request returns `503` with code `contextStoreUnavailable` and you can retry.

EXAMPLES
  Create a knowledge base

    $ sanity context create

  Create a knowledge base, as JSON

    $ sanity context create --json
```

## `sanity context delete KNOWLEDGEBASEID`

Delete a knowledge base

```
USAGE
  $ sanity context delete KNOWLEDGEBASEID [--json] [-y]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  -y, --yes  Skip confirmation prompt (unattended mode)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Delete a knowledge base

  Deletes the knowledge base and everything it owns: its sources, revisions, stored source files, and its documents in
  your organization's document store. While a build, refresh, apply, or sync is running, the request returns `409` with
  code `buildInFlight`. Retry after that work finishes.

EXAMPLES
  Delete a knowledge base

    $ sanity context delete <knowledgeBaseId>

  Delete a knowledge base, as JSON

    $ sanity context delete <knowledgeBaseId> --json
```

## `sanity context documents content KNOWLEDGEBASEID DOCUMENTID`

Get a document's markdown

```
USAGE
  $ sanity context documents content KNOWLEDGEBASEID DOCUMENTID [--json] [--format json|markdown|plain|raw] [--chunk <value>]
    [--lines <value>] [--line-numbers] [-o <file>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  DOCUMENTID       The document's ID.

FLAGS
  -o, --output=<file>    Write the content to this file instead of stdout
      --chunk=<value>    Return only this chunk's lines. Citations name the chunk they quote.
      --format=<option>  Response format. `json` (default) returns the markdown with its line numbers. `markdown` and
                         `plain` return the markdown alone, ready to pass to a model. `raw` returns the bytes the source
                         gave, before conversion: the uploaded file, the crawled page, the dataset document as JSON.
                         <options: json|markdown|plain|raw>
      --line-numbers     Number each line as citations number them
      --lines=<value>    Return only these lines, from 1 and inclusive: `10-20`, or `10` for line 10 to the end. A range
                         past the end returns up to the last line.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a document's markdown

  Returns the markdown a document converted to: the text builds read, and the line numbers citations use. Set `chunk` or
  `lines` to get part of it, and `format` to `markdown` or `plain` to get the text alone instead of JSON. Until the
  document is converted, the request returns `409` with code `documentNotConverted`. With `format=raw` it returns the
  document as its source gave it, as an attachment, or `409` with code `documentNotStored` when the document was too
  large to keep.

EXAMPLES
  Print a document's markdown

    $ sanity context documents content kb-abc123 document-def456

  Print lines 10 to 20, each with its line number

    $ sanity context documents content kb-abc123 document-def456 --lines 10-20 --line-numbers

  Download the original file

    $ sanity context documents content kb-abc123 document-def456 --format raw --output handbook.pdf
```

## `sanity context documents delete KNOWLEDGEBASEID DOCUMENTID`

Delete a document

```
USAGE
  $ sanity context documents delete KNOWLEDGEBASEID DOCUMENTID [--json] [-y]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  DOCUMENTID       The document's ID.

FLAGS
  -y, --yes  Skip confirmation prompt (unattended mode)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Delete a document

  Deletes a document from its source. A page that is still on the website comes back on the next sync of its source
  unless the crawl options exclude it. Entries that cite the document stay the same until the next build or refresh,
  which removes the citations.

EXAMPLES
  Delete a document

    $ sanity context documents delete <knowledgeBaseId> <documentId>

  Delete a document, as JSON

    $ sanity context documents delete <knowledgeBaseId> <documentId> --json
```

## `sanity context documents edit KNOWLEDGEBASEID DOCUMENTID`

Keep a missing document

```
USAGE
  $ sanity context documents edit KNOWLEDGEBASEID DOCUMENTID --state active [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  DOCUMENTID       The document's ID.

FLAGS
  --state=<option>  (required) Set to `active` to keep a `missing` page in the knowledge base. The count of crawls that
                    missed it starts again.
                    <options: active>

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Keep a missing document

  Keeps a `missing` web page in the knowledge base by setting its `state` back to `active`. A document that isn't
  `missing` returns `409` with code `documentInvalidState`.

EXAMPLES
  Keep a missing document

    $ sanity context documents edit <knowledgeBaseId> <documentId>

  Keep a missing document, as JSON

    $ sanity context documents edit <knowledgeBaseId> <documentId> --json
```

## `sanity context documents get KNOWLEDGEBASEID DOCUMENTID`

Get a document

```
USAGE
  $ sanity context documents get KNOWLEDGEBASEID DOCUMENTID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  DOCUMENTID       The document's ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a document

  Returns a document with its conversion status and the chunks of its markdown. Entry citations point at a document's
  chunks.

EXAMPLES
  Get a document

    $ sanity context documents get <knowledgeBaseId> <documentId>

  Get a document, as JSON

    $ sanity context documents get <knowledgeBaseId> <documentId> --json
```

## `sanity context documents list KNOWLEDGEBASEID`

List documents

```
USAGE
  $ sanity context documents list KNOWLEDGEBASEID [--json] [--limit <value>] [--source <value>] [--state
    active|missing|deleted] [--ids <value>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --ids=<value>     Comma-separated IDs of the documents to return, up to 200, in any state. Use it to look up the
                    documents entry citations point at.
  --limit=<value>   The maximum number of items to return.
  --source=<value>  Return only the documents of this source.
  --state=<option>  Return only documents in this state. Without it, `deleted` documents are left out.
                    <options: active|missing|deleted>

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List documents

  Lists the documents in a knowledge base: the pages, dataset documents and files its sources yield, which builds read
  and cite. Results are cursor-paginated, and you can filter them by `source` and `state`.

EXAMPLES
  List documents

    $ sanity context documents list <knowledgeBaseId>

  List documents, as JSON

    $ sanity context documents list <knowledgeBaseId> --json
```

## `sanity context entries get KNOWLEDGEBASEID PATH`

Get an entry and its content

```
USAGE
  $ sanity context entries get KNOWLEDGEBASEID PATH [--json]

ARGUMENTS
  KNOWLEDGEBASEID  Knowledge base ID
  PATH             Entry path, as listed by `sanity context entries list`

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get an entry and its content

EXAMPLES
  Print an entry and its content

    $ sanity context entries get kb-abc123 billing/refunds

  Output the entry, including citations, as JSON

    $ sanity context entries get kb-abc123 billing/refunds --json
```

## `sanity context entries list KNOWLEDGEBASEID`

List the entries a knowledge base build produced

```
USAGE
  $ sanity context entries list KNOWLEDGEBASEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  Knowledge base ID

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List the entries a knowledge base build produced

EXAMPLES
  List all entries for a knowledge base

    $ sanity context entries list kb-abc123

  Output entries as JSON

    $ sanity context entries list kb-abc123 --json
```

## `sanity context entries rebuild KNOWLEDGEBASEID ENTRYPATH`

Rebuild an entry from its sources

```
USAGE
  $ sanity context entries rebuild KNOWLEDGEBASEID ENTRYPATH [--json] [--watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  ENTRYPATH        The entry's slash-delimited path, such as `pricing/plans/free`, URL-encoded.

FLAGS
  --watch  Wait for the job to finish, exiting non-zero if it fails

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Rebuild an entry from its sources

  Queues a rewrite of the entry at `entryPath` from its cited sources and the active instructions, and returns a job ID
  immediately. The response also lists the other entries built from any of the same sources. An instruction applies to
  every entry built from its sources, so those entries can change too. Returns `422` with code `entryDocumentInvalid` if
  the entry document was edited into a shape the API cannot read.

EXAMPLES
  Rebuild an entry from its sources

    $ sanity context entries rebuild <knowledgeBaseId> <entryPath>

  Rebuild an entry from its sources, as JSON

    $ sanity context entries rebuild <knowledgeBaseId> <entryPath> --json
```

## `sanity context get KNOWLEDGEBASEID`

Get a knowledge base

```
USAGE
  $ sanity context get KNOWLEDGEBASEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a knowledge base

  Returns a knowledge base's metadata and state. `knowledgeBaseId` accepts the public ID (`kb...`) or the UUID, and you
  don't need to pass an organization. If you can't read the knowledge base, the request returns `404`. To read the built
  entries, query `sanity.context.entry` documents with GROQ from your organization's document store.

EXAMPLES
  Get a knowledge base

    $ sanity context get <knowledgeBaseId>

  Get a knowledge base, as JSON

    $ sanity context get <knowledgeBaseId> --json
```

## `sanity context instructions create KNOWLEDGEBASEID`

Create an instruction

```
USAGE
  $ sanity context instructions create KNOWLEDGEBASEID --statement <value> --scope-document-ids <value>... [--json]
    [--rebuild-paths <value>...] [--verified]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --rebuild-paths=<value>...       Paths of entries to rebuild under the new instruction right away. The response
                                   returns the rebuild job ID in `rebuildJobId`.
  --scope-document-ids=<value>...  (required) IDs of the documents the instruction applies to. Builds apply it when they
                                   write entries built from these documents. IDs of documents that no longer exist are
                                   dropped. If none exist, the request returns `422` with code
                                   `instructionScopeVanished`.
  --statement=<value>              (required) The instruction in plain language. Builds follow it over what the sources
                                   say.
  --[no-]verified                  Whether you already checked the instruction for entries that contradict it. When
                                   `true`, the background check that files issues for those entries is skipped. It still
                                   runs if the rebuild you requested in `rebuildPaths` does not start.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Create an instruction

  Creates a standing instruction for how entries built from its documents are written. Every instruction applies to
  specific documents, set in `scopeDocumentIds`. To rebuild entries under the new instruction right away, pass their
  paths in `rebuildPaths`. The response includes the rebuild job ID, or `null` if the rebuild could not start. The
  instruction is saved either way. After the instruction is saved, a background check files issues for entries that
  contradict it. If you already checked the instruction for contradictions, set `verified` to skip the background check.
  If the requested rebuild does not start, the background check runs even when `verified` is set.

EXAMPLES
  Create an instruction

    $ sanity context instructions create <knowledgeBaseId>

  Create an instruction, as JSON

    $ sanity context instructions create <knowledgeBaseId> --json
```

## `sanity context instructions delete KNOWLEDGEBASEID INSTRUCTIONID`

Delete an instruction

```
USAGE
  $ sanity context instructions delete KNOWLEDGEBASEID INSTRUCTIONID [--json] [--rebuild] [-y]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  INSTRUCTIONID    The instruction's ID.

FLAGS
  -y, --yes           Skip confirmation prompt (unattended mode)
      --[no-]rebuild  Set to `true` to rebuild every entry built from the instruction's documents once it is deleted, so
                      pages written under the instruction reflect their documents again. The response returns the
                      rebuild job ID in `rebuildJobId`.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Delete an instruction

  Deletes the instruction. Builds stop applying it from the next run. Entries already written under it keep their text
  until they are rebuilt; pass `rebuild=true` to rebuild every entry built from its documents right away.

EXAMPLES
  Delete an instruction

    $ sanity context instructions delete <knowledgeBaseId> <instructionId>

  Delete an instruction, as JSON

    $ sanity context instructions delete <knowledgeBaseId> <instructionId> --json
```

## `sanity context instructions edit KNOWLEDGEBASEID INSTRUCTIONID`

Update an instruction

```
USAGE
  $ sanity context instructions edit KNOWLEDGEBASEID INSTRUCTIONID [--json] [--statement <value>] [--scope-document-ids
    <value>...]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  INSTRUCTIONID    The instruction's ID.

FLAGS
  --scope-document-ids=<value>...  IDs of the documents the instruction applies to. Replaces the current list. Omit it
                                   to keep the current documents. IDs of documents that no longer exist are dropped. If
                                   none exist, the request returns `422` with code `instructionScopeVanished`.
  --statement=<value>              The new instruction text. Omit it to keep the current text.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Update an instruction

  Updates the instruction's statement or documents. The change applies from the next build. Any update also reactivates
  an archived instruction and ties it to the current content of its documents.

EXAMPLES
  Update an instruction

    $ sanity context instructions edit <knowledgeBaseId> <instructionId>

  Update an instruction, as JSON

    $ sanity context instructions edit <knowledgeBaseId> <instructionId> --json
```

## `sanity context issues apply KNOWLEDGEBASEID ISSUEIDS`

Accept and apply issues

```
USAGE
  $ sanity context issues apply KNOWLEDGEBASEID ISSUEIDS... [--json] [--watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  ISSUEIDS...      The IDs of the issues to accept and apply.

FLAGS
  --watch  Wait for the job to finish, exiting non-zero if it fails

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Accept and apply issues

  Accepts the issues in `issueIds`, then queues a job that applies them, rewrites the affected entries, and saves a new
  revision. Returns a job ID. IDs of issues that no longer exist are skipped. Returns `409` with code
  `issueNotAutoApplicable`, and accepts none of the issues, if any of them cannot be applied: a `conflict` (resolve it
  with `POST .../issues/{issueId}/resolve`), or an `update_required` issue whose `scopePath` is `*` or names an entry
  that no longer exists. Dismiss those instead.

EXAMPLES
  Accept and apply issues

    $ sanity context issues apply <knowledgeBaseId>

  Accept and apply issues, as JSON

    $ sanity context issues apply <knowledgeBaseId> --json
```

## `sanity context issues dismiss KNOWLEDGEBASEID ISSUEID`

Dismiss an issue

```
USAGE
  $ sanity context issues dismiss KNOWLEDGEBASEID ISSUEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  ISSUEID          The issue's document ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Dismiss an issue

  Marks the issue as rejected. If the issue already left triage, the request returns it unchanged. Returns `422` with
  code `issueDocumentInvalid` if the issue document was edited into a shape the API cannot verify. Returns `409` with
  code `issueTransitionConflict` if another change to the issue happened at the same time. You can safely retry a `409`.

EXAMPLES
  Dismiss an issue

    $ sanity context issues dismiss <knowledgeBaseId> <issueId>

  Dismiss an issue, as JSON

    $ sanity context issues dismiss <knowledgeBaseId> <issueId> --json
```

## `sanity context issues get KNOWLEDGEBASEID ISSUEID`

Get details of an issue

```
USAGE
  $ sanity context issues get KNOWLEDGEBASEID ISSUEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  Knowledge base ID
  ISSUEID          Issue ID

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get details of an issue

EXAMPLES
  Get details of a specific issue

    $ sanity context issues get kb-abc123 issue.def456

  Output the issue as JSON

    $ sanity context issues get kb-abc123 issue.def456 --json
```

## `sanity context issues list KNOWLEDGEBASEID`

List issues found by knowledge base builds

```
USAGE
  $ sanity context issues list KNOWLEDGEBASEID [--json] [--kind conflict|update_required] [--scope <path>] [--severity
    critical|suggestion] [--status open|accepted|rejected]

ARGUMENTS
  KNOWLEDGEBASEID  Knowledge base ID

FLAGS
  --kind=<option>      Only list issues of this kind
                       <options: conflict|update_required>
  --scope=<path>       Only list issues about this entry path or anything under it (`*` for knowledge-base-wide issues)
  --severity=<option>  Only list issues of this severity
                       <options: critical|suggestion>
  --status=<option>    Only list issues with this status (rejected = dismissed, accepted = resolved or applied)
                       <options: open|accepted|rejected>

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List issues found by knowledge base builds

EXAMPLES
  List all issues for a knowledge base

    $ sanity context issues list kb-abc123

  List issues awaiting triage

    $ sanity context issues list kb-abc123 --status open

  List critical conflicts

    $ sanity context issues list kb-abc123 --kind conflict --severity critical

  List issues about entries under billing/

    $ sanity context issues list kb-abc123 --scope billing

  Output issues as JSON

    $ sanity context issues list kb-abc123 --json
```

## `sanity context issues reopen KNOWLEDGEBASEID ISSUEID`

Reopen an accepted conflict

```
USAGE
  $ sanity context issues reopen KNOWLEDGEBASEID ISSUEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  ISSUEID          The issue's document ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Reopen an accepted conflict

  Returns an accepted conflict issue to triage, clears its resolution, and deletes the instruction the resolution
  created. Reopening an open or dismissed conflict returns it unchanged. Other issue types return `422` with code
  `issueNotResolvable`.

EXAMPLES
  Reopen an accepted conflict

    $ sanity context issues reopen <knowledgeBaseId> <issueId>

  Reopen an accepted conflict, as JSON

    $ sanity context issues reopen <knowledgeBaseId> <issueId> --json
```

## `sanity context issues resolve KNOWLEDGEBASEID ISSUEID`

Resolve a conflict issue

```
USAGE
  $ sanity context issues resolve KNOWLEDGEBASEID ISSUEID [--json] [--watch] [--side <value>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  ISSUEID          The issue's document ID.

FLAGS
  --side=<value>  Index of the correct side, as listed by `sanity context issues get`
  --watch         Wait for the job to finish, exiting non-zero if it fails

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Resolve a conflict issue

  Resolves a conflict issue by choosing one of its sides. Set `resolution` to the index of a side in `content.sides`.
  For a conflict on a single entry, index `0` is the entry's current content, so choosing it keeps the entry as it is.
  Choosing any other side rewrites the entry, and the returned `jobId` tracks the rewrite. The decision becomes a
  standing instruction for every future build, and `resolvedBy` records who made it. To change a decision, resolve the
  accepted conflict again. Other issue types, dismissed conflicts, and out-of-range indexes return `422` with code
  `issueNotResolvable`.

EXAMPLES
  Choose the correct side interactively

    $ sanity context issues resolve kb-abc123 issue-def456

  Choose side 1 and wait for the entry rewrite

    $ sanity context issues resolve kb-abc123 issue-def456 --side 1 --watch
```

## `sanity context jobs get KNOWLEDGEBASEID JOBID`

Get a job

```
USAGE
  $ sanity context jobs get KNOWLEDGEBASEID JOBID [--json] [--watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  JOBID            The job ID returned by the endpoint that started the work.

FLAGS
  --watch  Wait for the job to finish, exiting non-zero if it fails

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a job

  Returns the status of a background job, such as a build, sync, or refresh. The endpoint that starts the work returns
  the job ID. A job cancelled before it started never ran, so it returns 404.

EXAMPLES
  Get a job

    $ sanity context jobs get <knowledgeBaseId> <jobId>

  Get a job, as JSON

    $ sanity context jobs get <knowledgeBaseId> <jobId> --json
```

## `sanity context list`

List knowledge bases

```
USAGE
  $ sanity context list [--json] [--limit <value>] [--include-drafts] [--organization <id>]

FLAGS
  --[no-]include-drafts  Set to `true` to also list the organization's drafts, which have `state` set to `draft`. Drafts
                         count toward the plan's knowledge base limit, and `createdBy` says who started each one.
  --limit=<value>        The maximum number of items to return.

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization ID (overrides CLI configuration)

DESCRIPTION
  List knowledge bases

  Returns the knowledge bases you can access in the organization set by `organizationId`. Drafts are left out unless you
  set `includeDrafts` to `true`. Results are cursor-paginated, newest first.

EXAMPLES
  List knowledge bases

    $ sanity context list

  List knowledge bases, as JSON

    $ sanity context list --json
```

## `sanity context mcp create NAME`

Create a Context MCP endpoint that serves knowledge bases and a dataset to agents

```
USAGE
  $ sanity context mcp create NAME [--organization <id>] [-p <id> -d <name>] [--groq-filter <value> ] [--instructions
    <value>] [--knowledge-base <id>...] [--perspective published|drafts|raw ] [--semantic-search ] [--title <value>]
    [--workspace <value> ]

ARGUMENTS
  NAME  Permanent MCP endpoint name used in its URL, made of lowercase letters, digits and hyphens

FLAGS
  -d, --dataset=<name>          Dataset the endpoint serves
      --groq-filter=<value>     GROQ filter that limits which dataset documents the endpoint serves
      --instructions=<value>    Instructions the endpoint serves to connecting agents
      --knowledge-base=<id>...  Knowledge base the endpoint serves; repeat the flag to serve several
      --perspective=<option>    Perspective agents query the dataset with
                                <options: published|drafts|raw>
      --[no-]semantic-search    Let agents use semantic search on the dataset (--no-semantic-search to turn it off)
      --title=<value>           MCP endpoint title
      --workspace=<value>       Studio workspace whose schema agents use, instead of the first workspace

OVERRIDE FLAGS
  -p, --project=<id>       Project the dataset belongs to (overrides CLI configuration)
      --organization=<id>  Organization to create the MCP endpoint in (overrides CLI configuration)

DESCRIPTION
  Create a Context MCP endpoint that serves knowledge bases and a dataset to agents

EXAMPLES
  Create an MCP endpoint that serves two knowledge bases

    $ sanity context mcp create support --title "Support" --knowledge-base kb-abc123 --knowledge-base kb-def456

  Create an MCP endpoint that serves the products in a dataset

    $ sanity context mcp create catalog --title "Catalog" --project abc123 --dataset production --perspective drafts \
      --groq-filter '_type in ["product"]'
```

## `sanity context mcp delete NAME`

Delete a Context MCP endpoint, which disconnects any agents using it

```
USAGE
  $ sanity context mcp delete NAME [--organization <id>] [-y]

ARGUMENTS
  NAME  MCP endpoint name, as in its URL

FLAGS
  -y, --yes  Skip confirmation prompt (unattended mode)

OVERRIDE FLAGS
  --organization=<id>  Organization the MCP endpoint belongs to (overrides CLI configuration)

DESCRIPTION
  Delete a Context MCP endpoint, which disconnects any agents using it

EXAMPLES
  Delete an MCP endpoint after confirmation

    $ sanity context mcp delete support

  Delete an MCP endpoint without confirmation prompt

    $ sanity context mcp delete support --yes
```

## `sanity context mcp get NAME`

Get details of a Context MCP endpoint, including its URL

```
USAGE
  $ sanity context mcp get NAME [--json] [--organization <id>]

ARGUMENTS
  NAME  MCP endpoint name, as in its URL

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization the MCP endpoint belongs to (overrides CLI configuration)

DESCRIPTION
  Get details of a Context MCP endpoint, including its URL

EXAMPLES
  Get details of the "support" MCP endpoint

    $ sanity context mcp get support

  Output an MCP endpoint in a specific organization as JSON

    $ sanity context mcp get support --organization org-abc123 --json
```

## `sanity context mcp initial-context MCPENDPOINT`

Get an MCP endpoint's initial context

```
USAGE
  $ sanity context mcp initial-context MCPENDPOINT [--json] [--link-resolver <value>] [--heading_offset <value>] [--organization
    <id>]

ARGUMENTS
  MCPENDPOINT  The MCP endpoint's name, set when the endpoint was created.

FLAGS
  --heading_offset=<value>  How many levels to shift markdown headings down, from `0` to `6`. Defaults to `1`, so `#`
                            becomes `##`.
  --link-resolver=<value>   A JSON array that adds `_url` fields to query results. Each item has `types` (document
                            types), `baseUrl`, and an optional `slugExpression`, a GROQ expression that defaults to
                            `slug.current`. Invalid JSON is ignored.

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization ID (overrides CLI configuration)

DESCRIPTION
  Get an MCP endpoint's initial context

  Returns the same text as the `initial_context` MCP tool, as plain text you can add to a system prompt.
  `heading_offset` shifts markdown headings down by that many levels. The default is `1`, so `#` becomes `##`.

EXAMPLES
  Get an MCP endpoint's initial context

    $ sanity context mcp initial-context <mcpEndpoint>

  Get an MCP endpoint's initial context, as JSON

    $ sanity context mcp initial-context <mcpEndpoint> --json
```

## `sanity context mcp list`

List Context MCP endpoints in an organization

```
USAGE
  $ sanity context mcp list [--json] [--organization <id>]

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization to list MCP endpoints for (overrides CLI configuration)

DESCRIPTION
  List Context MCP endpoints in an organization

EXAMPLES
  List MCP endpoints, selecting the organization interactively

    $ sanity context mcp list

  Output the MCP endpoints of a specific organization as JSON

    $ sanity context mcp list --organization org-abc123 --json
```

## `sanity context mcp status NAME`

Check whether an agent connecting with your credentials can use a Context MCP endpoint

```
USAGE
  $ sanity context mcp status NAME [--json] [--organization <id>]

ARGUMENTS
  NAME  MCP endpoint name, as in its URL

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization the MCP endpoint belongs to (overrides CLI configuration)

DESCRIPTION
  Check whether an agent connecting with your credentials can use a Context MCP endpoint

EXAMPLES
  Check the "support" MCP endpoint

    $ sanity context mcp status support
```

## `sanity context mcp update NAME`

Update a Context MCP endpoint

```
USAGE
  $ sanity context mcp update NAME [--organization <id>] [--add-knowledge-base <id>...] [-p <id> -d <name>]
    [--groq-filter <value>] [--instructions <value>] [--no-dataset | ] [--perspective published|drafts|raw]
    [--remove-knowledge-base <id>...] [--semantic-search] [--title <value>] [--workspace <value>]

ARGUMENTS
  NAME  MCP endpoint name, as in its URL

FLAGS
  -d, --dataset=<name>                 Dataset the endpoint serves, replacing its current dataset
      --add-knowledge-base=<id>...     Knowledge base to add to the endpoint; repeat the flag to add several
      --groq-filter=<value>            GROQ filter that limits which dataset documents the endpoint serves ("" removes
                                       it)
      --instructions=<value>           Instructions the endpoint serves to connecting agents ("" removes them)
      --no-dataset                     Stop serving the dataset, which also removes the GROQ filter
      --perspective=<option>           Perspective agents query the dataset with
                                       <options: published|drafts|raw>
      --remove-knowledge-base=<id>...  Knowledge base to remove from the endpoint; repeat the flag to remove several
      --[no-]semantic-search           Let agents use semantic search on the dataset (--no-semantic-search to turn it
                                       off)
      --title=<value>                  New MCP endpoint title
      --workspace=<value>              Studio workspace whose schema agents use ("" goes back to the first workspace)

OVERRIDE FLAGS
  -p, --project=<id>       Project the dataset belongs to (overrides CLI configuration)
      --organization=<id>  Organization the MCP endpoint belongs to (overrides CLI configuration)

DESCRIPTION
  Update a Context MCP endpoint

  Only the settings you pass change. Dataset settings (--workspace, --perspective, --semantic-search) apply to the
  endpoint's dataset and start from the defaults when --dataset switches to another dataset.

EXAMPLES
  Rename an MCP endpoint

    $ sanity context mcp update support --title "Customer support"

  Serve a different knowledge base

    $ sanity context mcp update support --add-knowledge-base kb-def456 --remove-knowledge-base kb-abc123

  Switch to another dataset and query its drafts

    $ sanity context mcp update catalog --project abc123 --dataset staging --perspective drafts

  Stop serving the dataset

    $ sanity context mcp update support --no-dataset

  Remove the instructions

    $ sanity context mcp update support --instructions ""
```

## `sanity context query QUERY`

Query an organization's Context documents with GROQ

```
USAGE
  $ sanity context query QUERY [--json] [--organization <id>] [--params <json>]

ARGUMENTS
  QUERY  GROQ query to run against the organization's Context documents

FLAGS
  --params=<json>  Query parameters as a JSON object

GLOBAL FLAGS
  --json  Format output as json.

OVERRIDE FLAGS
  --organization=<id>  Organization to query (overrides CLI configuration)

DESCRIPTION
  Query an organization's Context documents with GROQ

EXAMPLES
  List open issues across all knowledge bases

    $ sanity context query '*[_type == "sanity.context.issue" && status == "open"]{_id, knowledgeBaseId}'

  List the entry paths of one knowledge base as plain JSON

    $ sanity context query '*[_type == "sanity.context.entry" && knowledgeBaseId == $kb].path' --params '{"kb": \
      "kb-abc123"}' --json
```

## `sanity context sources create KNOWLEDGEBASEID`

Add a source

```
USAGE
  $ sanity context sources create KNOWLEDGEBASEID [--json] [--type web|sanity-dataset|files] [--url <value> | --query
    <value> | --file <path> | --text <path|->] [--include-paths <value>...] [--exclude-paths <value>...] [--max-depth
    <value>] [--sitemap-only] [--ignore-query-parameters] [--page-limit <value>] [--dry-run] [--sanity-project-id
    <value>] [--sanity-dataset-id <value>] [--title <value>] [--content-type text/markdown|text/plain] [--watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --content-type=<option>         The format of `content`: `text/markdown` (the default) or `text/plain`. Only with
                                  `content`. Only for type files.
                                  <options: text/markdown|text/plain>
  --[no-]dry-run                  Set to `true` to estimate what a crawl would fetch without adding the source. The
                                  response is then `200` with a preview of the pages the site has, grouped by path. Only
                                  for type web.
  --exclude-paths=<value>...      Regular expressions for URL paths to skip. Pages whose path matches one of them aren't
                                  crawled. Only for type web.
  --file=<path>                   Local file to upload as a files source: a document, or a zip, tar or gzip archive of
                                  them
  --[no-]ignore-query-parameters  Whether to treat URLs that differ only by query string as one page. New crawls set it
                                  to `true` unless you set it. Set it to `false` when the query string selects different
                                  content, such as pagination. Only for type web.
  --include-paths=<value>...      Regular expressions for URL paths to crawl. When set, the crawl only includes pages
                                  whose path matches one of them. Only for type web.
  --max-depth=<value>             How many levels deep the crawl goes from the root URL. Only for type web.
  --page-limit=<value>            The maximum number of pages to crawl. The crawl can stop sooner when the knowledge
                                  base reaches its source limit. Only for type web.
  --query=<value>                 A GROQ query that selects the documents, with an optional projection. Each sync runs
                                  it again. Only for type sanity-dataset.
  --sanity-dataset-id=<value>     The dataset to read documents from. Only for type sanity-dataset.
  --sanity-project-id=<value>     The ID of the Sanity project to read documents from. You need full read access to the
                                  dataset and, on its project, the Administrator or Developer role or a custom role that
                                  can create datasets. Only for type sanity-dataset.
  --[no-]sitemap-only             Whether to crawl only the pages listed in the site's sitemap. Only for type web.
  --text=<path|->                 Text or markdown to hold as a files source, read from a local file or `-` for stdin
  --title=<value>                 The source's title. Only for type files.
  --type=<option>                 The source type. `web` crawls a website. Inferred from the other flags when left out.
                                  <options: web|sanity-dataset|files>
  --url=<value>                   The URL to start crawling from. It must be a public `http` or `https` URL. Only for
                                  type web.
  --watch                         Wait for the sync to settle, exiting non-zero unless it completes: when it fails, is
                                  cancelled or is held for confirmation

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Add a source

  Adds a source to a knowledge base. Set `type` to choose what it reads:

  - `web`: a website, crawled from `url`
  - `sanity-dataset`: the documents a GROQ query selects in a Sanity dataset
  - `files`: files you upload with `POST .../sources/{sourceId}/uploads`, or text you send in `content`

  A website or dataset starts its first sync right away. A `files` source syncs when you upload a file, or right away
  when you send `content`: one request stores the text, adds the source and starts its sync. For a website, set `dryRun`
  to `true` to preview the crawl without adding the source.

  Adding a website that is already a source returns `409` with code `webSourceRootConflict`, and adding more websites
  than your limit allows returns `409` with code `webSourceRootLimitExceeded`. When the organization's knowledge bases
  already hold as many source chunks as its plan allows, returns `403` with code `planLimitReached` and adds nothing.
  Supports the `Idempotency-Key` header.

EXAMPLES
  Crawl a website

    $ sanity context sources create kb-abc123 --url https://example.com/docs

  Estimate how many pages a crawl of /docs would find, without adding it

    $ sanity context sources create kb-abc123 --url https://example.com/docs --dry-run

  Read the documents a GROQ query selects from a Sanity dataset

    $ sanity context sources create kb-abc123 --query '*[_type == "article"]' --sanity-project-id abc123 \
      --sanity-dataset-id production

  Upload a local file and wait for its sync

    $ sanity context sources create kb-abc123 --file ./handbook.pdf --watch

  Add markdown from stdin

    cat refunds.md | sanity context sources create kb-abc123 --text - --title "Refund policy"
```

## `sanity context sources delete KNOWLEDGEBASEID SOURCEID`

Delete a source

```
USAGE
  $ sanity context sources delete KNOWLEDGEBASEID SOURCEID [--json] [-y]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

FLAGS
  -y, --yes  Skip confirmation prompt (unattended mode)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Delete a source

  Removes a source and its documents from the knowledge base, and starts a refresh that removes their citations from
  entries and deletes the entries left with none. A source no other knowledge base uses stops syncing and is deleted
  once that refresh has run.

EXAMPLES
  Delete a source

    $ sanity context sources delete <knowledgeBaseId> <sourceId>

  Delete a source, as JSON

    $ sanity context sources delete <knowledgeBaseId> <sourceId> --json
```

## `sanity context sources edit KNOWLEDGEBASEID SOURCEID`

Update a source

```
USAGE
  $ sanity context sources edit KNOWLEDGEBASEID SOURCEID [--json] [--title <value>] [--include-paths <value>...]
    [--exclude-paths <value>...] [--max-depth <value>] [--sitemap-only] [--ignore-query-parameters] [--page-limit
    <value>] [--query <value>] [--sync-frequency weekly|monthly|null] [--confirm-deletions]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

FLAGS
  --[no-]confirm-deletions        Set to `true` to apply new crawl options that delete many documents. Without it, a
                                  change that would delete all of the documents, or five or more that are over a fifth
                                  of them, returns `409` with code `sourceDeletionsUnconfirmed`.
  --exclude-paths=<value>...      Regular expressions for URL paths to skip. Pages whose path matches one of them aren't
                                  crawled.
  --[no-]ignore-query-parameters  Whether to treat URLs that differ only by query string as one page. New crawls set it
                                  to `true` unless you set it. Set it to `false` when the query string selects different
                                  content, such as pagination.
  --include-paths=<value>...      Regular expressions for URL paths to crawl. When set, the crawl only includes pages
                                  whose path matches one of them.
  --max-depth=<value>             How many levels deep the crawl goes from the root URL.
  --page-limit=<value>            The maximum number of pages to crawl. The crawl can stop sooner when the knowledge
                                  base reaches its source limit.
  --query=<value>                 For a `sanity-dataset` source, the GROQ query, replacing the stored one. A sync is
                                  queued, and removes the documents the query no longer returns.
  --[no-]sitemap-only             Whether to crawl only the pages listed in the site's sitemap.
  --sync-frequency=<option>       For a `web` or `sanity-dataset` source, how often it syncs on its own: `weekly` or
                                  `monthly`. `null` stops scheduled syncs, and you can still start a sync yourself.
                                  Setting a frequency requires a plan that includes scheduled syncs; without one, the
                                  request returns `403` with code `featureNotInPlan`. Pass `null` to clear it.
                                  <options: weekly|monthly|null>
  --title=<value>                 The source's title.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Update a source

  Changes a source's title, a website's crawl options, a dataset's query, or how often a website or dataset syncs on its
  own. New crawl options delete the documents whose path they leave out. When that would delete all of the source's
  documents, or five or more that are over a fifth of them, the request returns `409` with code
  `sourceDeletionsUnconfirmed` until you send it again with `confirmDeletions` set to `true`. New crawl options sent
  while the source syncs return `409` with code `syncInProgress`; send them again once the sync finishes. A new query
  queues a sync, which removes the documents the query no longer selects.

  Crawl options on a source that isn't a website, a query on one that isn't a dataset, or a sync frequency on a `files`
  source, return `422` with code `sourceTypeMismatch`. Setting a sync frequency on a plan without scheduled syncs
  returns `403` with code `featureNotInPlan`; setting it to `null` always works.

EXAMPLES
  Update a source

    $ sanity context sources edit <knowledgeBaseId> <sourceId>

  Update a source, as JSON

    $ sanity context sources edit <knowledgeBaseId> <sourceId> --json
```

## `sanity context sources get KNOWLEDGEBASEID SOURCEID`

Get a source

```
USAGE
  $ sanity context sources get KNOWLEDGEBASEID SOURCEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a source

  Returns a source with its settings, document counts and latest sync.

EXAMPLES
  Get a source

    $ sanity context sources get <knowledgeBaseId> <sourceId>

  Get a source, as JSON

    $ sanity context sources get <knowledgeBaseId> <sourceId> --json
```

## `sanity context sources list KNOWLEDGEBASEID`

List sources

```
USAGE
  $ sanity context sources list KNOWLEDGEBASEID [--json] [--limit <value>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --limit=<value>  The maximum number of items to return.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List sources

  Lists the sources of a knowledge base: the websites, Sanity datasets and files its documents come from, each with its
  document counts and its latest sync. Results are cursor-paginated.

EXAMPLES
  List sources

    $ sanity context sources list <knowledgeBaseId>

  List sources, as JSON

    $ sanity context sources list <knowledgeBaseId> --json
```

## `sanity context sources sync KNOWLEDGEBASEID SOURCEID`

Sync a source

```
USAGE
  $ sanity context sources sync KNOWLEDGEBASEID SOURCEID [--json] [--watch]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

FLAGS
  --watch  Wait for the sync to settle, exiting non-zero unless it completes: when it fails, is cancelled or is held for
           confirmation

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Sync a source

  Starts a sync of the source. A website or dataset is read again: its sync is queued, and starts once any sync of the
  source that is running ends, including the first one that started when it was added. Asking again while one waits
  queues nothing more. Follow it with the source's `latestSync`.

  For a `files` source, set `uploadId` to the upload whose file the source should hold from now on; without it, the
  source reads its current file again. Its sync starts at once and returns a job ID to poll; the finished job's `result`
  names the sync and whether it is `held`. While a sync of a `files` source is running, including the first one, the
  request returns `409` with code `syncInProgress` and leaves the upload for a later request. An `uploadId` whose file
  never arrived returns `404` with code `uploadNotFound`, and an `uploadId` on a source that isn't `files` returns `422`
  with code `sourceTypeMismatch`.

  Supports the `Idempotency-Key` header.

EXAMPLES
  Sync a source

    $ sanity context sources sync <knowledgeBaseId> <sourceId>

  Sync a source, as JSON

    $ sanity context sources sync <knowledgeBaseId> <sourceId> --json
```

## `sanity context sources syncs confirm KNOWLEDGEBASEID SOURCEID SYNCID`

Confirm a held sync's deletions

```
USAGE
  $ sanity context sources syncs confirm KNOWLEDGEBASEID SOURCEID SYNCID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.
  SYNCID           The sync's ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Confirm a held sync's deletions

  Deletes the documents a `held` sync didn't find, unless a sync has found them since, completes the sync, and starts a
  refresh of each knowledge base that uses the source, which removes their citations from entries. A sync that isn't
  `held` returns `409` with code `syncNotHeld`.

EXAMPLES
  Confirm a held sync's deletions

    $ sanity context sources syncs confirm <knowledgeBaseId> <sourceId> <syncId>

  Confirm a held sync's deletions, as JSON

    $ sanity context sources syncs confirm <knowledgeBaseId> <sourceId> <syncId> --json
```

## `sanity context sources syncs discard KNOWLEDGEBASEID SOURCEID SYNCID`

Discard a held sync's deletions

```
USAGE
  $ sanity context sources syncs discard KNOWLEDGEBASEID SOURCEID SYNCID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.
  SYNCID           The sync's ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Discard a held sync's deletions

  Completes a `held` sync without deleting anything: every document stays as it is. A sync that isn't `held` returns
  `409` with code `syncNotHeld`.

EXAMPLES
  Discard a held sync's deletions

    $ sanity context sources syncs discard <knowledgeBaseId> <sourceId> <syncId>

  Discard a held sync's deletions, as JSON

    $ sanity context sources syncs discard <knowledgeBaseId> <sourceId> <syncId> --json
```

## `sanity context sources syncs get KNOWLEDGEBASEID SOURCEID SYNCID`

Get a sync

```
USAGE
  $ sanity context sources syncs get KNOWLEDGEBASEID SOURCEID SYNCID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.
  SYNCID           The sync's ID.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Get a sync

  Returns one sync of a source with its status and counts.

EXAMPLES
  Get a sync

    $ sanity context sources syncs get <knowledgeBaseId> <sourceId> <syncId>

  Get a sync, as JSON

    $ sanity context sources syncs get <knowledgeBaseId> <sourceId> <syncId> --json
```

## `sanity context sources syncs list KNOWLEDGEBASEID SOURCEID`

List a source's syncs

```
USAGE
  $ sanity context sources syncs list KNOWLEDGEBASEID SOURCEID [--json] [--limit <value>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

FLAGS
  --limit=<value>  The maximum number of items to return.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List a source's syncs

  Lists the syncs of a source, newest first. Results are cursor-paginated.

EXAMPLES
  List a source's syncs

    $ sanity context sources syncs list <knowledgeBaseId> <sourceId>

  List a source's syncs, as JSON

    $ sanity context sources syncs list <knowledgeBaseId> <sourceId> --json
```

## `sanity context sources upload KNOWLEDGEBASEID SOURCEID`

Upload a file to a source

```
USAGE
  $ sanity context sources upload KNOWLEDGEBASEID SOURCEID --file <path> [--json] [--watch] [--content-type <type>]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.
  SOURCEID         The source's ID.

FLAGS
  --content-type=<type>  MIME type of the file, inferred from the file extension when omitted
  --file=<path>          (required) Local file to upload: a document, or a zip, tar or gzip archive of them
  --watch                Wait for the sync to settle, exiting non-zero unless it completes: when it fails, is cancelled
                         or is held for confirmation

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Upload a file to a source

  Upload a new file to a files source, replacing the one it holds, and sync it

EXAMPLES
  Replace the file a source holds

    $ sanity context sources upload kb-abc123 source-def456 --file ./handbook.pdf

  Replace the file and wait for its sync to finish

    $ sanity context sources upload kb-abc123 source-def456 --file ./handbook.pdf --watch
```

## `sanity context sync KNOWLEDGEBASEID`

Sync every source

```
USAGE
  $ sanity context sync KNOWLEDGEBASEID [--json]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Sync every source

  Queues a sync of every website and dataset source, which starts once any sync of the source that is running ends.
  `files` sources sync when you upload a file. New documents, from these syncs or waiting from earlier ones, are then
  placed in the knowledge base right away instead of waiting to be placed together with the documents that follow them.
  This covers the documents that arrive within an hour of the request. A refresh writes a limited number of entries, so
  a large batch is placed over several refreshes.

EXAMPLES
  Sync every source

    $ sanity context sync <knowledgeBaseId>

  Sync every source, as JSON

    $ sanity context sync <knowledgeBaseId> --json
```

## `sanity context update KNOWLEDGEBASEID`

Update a knowledge base

```
USAGE
  $ sanity context update KNOWLEDGEBASEID [--json] [--title <value>] [--description <value>] [--draft]

ARGUMENTS
  KNOWLEDGEBASEID  The knowledge base's ID (`kb...`), its `publicId`. Its UUID `id` is also accepted.

FLAGS
  --description=<value>  The knowledge base's new description.
  --[no-]draft           Set to `false` to finish a draft, so it can be built and is listed with your other knowledge
                         bases. The knowledge base needs a title, sent here or set before. Ignored when the knowledge
                         base isn't a draft. A finished knowledge base can't become a draft again.
  --title=<value>        The knowledge base's new title.

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Update a knowledge base

  Updates the title or the description, or finishes a draft (`draft: false`). Fields equal to their current value are
  ignored, so sending the current values changes nothing. Finishing a draft with no title returns `422` with code
  `draftTitleRequired`. How often a website or dataset syncs is set on the source, with `PATCH .../sources/{sourceId}`.

EXAMPLES
  Update a knowledge base

    $ sanity context update <knowledgeBaseId>

  Update a knowledge base, as JSON

    $ sanity context update <knowledgeBaseId> --json
```

## `sanity cors add ORIGIN`

Add a CORS origin to the project

```
USAGE
  $ sanity cors add ORIGIN [-p <id>] [--credentials] [-y]

ARGUMENTS
  ORIGIN  Origin to allow (e.g., https://example.com)

FLAGS
  -y, --yes               Confirm risky wildcard origins without prompting
      --[no-]credentials  Allow credentials (token/cookie) to be sent from this origin

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to add CORS origin to (overrides CLI configuration)

DESCRIPTION
  Add a CORS origin to the project

EXAMPLES
  Interactively add a CORS origin

    $ sanity cors add

  Add a localhost origin without credentials

    $ sanity cors add http://localhost:3000 --no-credentials

  Add a production origin with credentials allowed

    $ sanity cors add https://myapp.com --credentials

  Add a CORS origin for a specific project

    $ sanity cors add https://myapp.com --project abc123
```

## `sanity cors delete [ORIGIN]`

Delete a CORS origin from the project

```
USAGE
  $ sanity cors delete [ORIGIN] [-p <id>]

ARGUMENTS
  [ORIGIN]  Origin to delete (will prompt if not provided)

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete CORS origin from (overrides CLI configuration)

DESCRIPTION
  Delete a CORS origin from the project

EXAMPLES
  Interactively select and delete a CORS origin

    $ sanity cors delete

  Delete a specific CORS origin

    $ sanity cors delete https://example.com

  Delete a CORS origin from a specific project

    $ sanity cors delete --project abc123
```

## `sanity cors list`

List CORS origins for the project

```
USAGE
  $ sanity cors list [-p <id>]

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list CORS origins for (overrides CLI configuration)

DESCRIPTION
  List CORS origins for the project

EXAMPLES
  List CORS origins for the project

    $ sanity cors list

  List CORS origins for a specific project

    $ sanity cors list --project abc123
```

## `sanity datasets alias create [ALIASNAME] [TARGETDATASET]`

Create a dataset alias for the project

```
USAGE
  $ sanity datasets alias create [ALIASNAME] [TARGETDATASET] [-p <id>]

ARGUMENTS
  [ALIASNAME]      Dataset alias name to create
  [TARGETDATASET]  Target dataset name to link the alias to

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to create dataset alias in (overrides CLI configuration)

DESCRIPTION
  Create a dataset alias for the project

EXAMPLES
  Create alias in a specific project

    $ sanity datasets alias create --project abc123 conference conf-2025

  Create an alias with interactive prompts

    $ sanity datasets alias create

  Create alias named "conference" with interactive dataset selection

    $ sanity datasets alias create conference

  Create alias "conference" linked to "conf-2025" dataset

    $ sanity datasets alias create conference conf-2025
```

## `sanity datasets alias delete ALIASNAME`

Delete a dataset alias from the project

```
USAGE
  $ sanity datasets alias delete ALIASNAME [-p <id>] [--force]

ARGUMENTS
  ALIASNAME  Dataset alias name to delete

FLAGS
  --force  Skip confirmation prompt and delete immediately

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete dataset alias from (overrides CLI configuration)

DESCRIPTION
  Delete a dataset alias from the project

EXAMPLES
  Delete alias named "conference" with confirmation prompt

    $ sanity datasets alias delete conference

  Delete alias named "conference" without confirmation prompt

    $ sanity datasets alias delete conference --force
```

## `sanity datasets alias link [ALIASNAME] [TARGETDATASET]`

Link a dataset alias to a dataset in the project

```
USAGE
  $ sanity datasets alias link [ALIASNAME] [TARGETDATASET] [-p <id>] [--force]

ARGUMENTS
  [ALIASNAME]      Dataset alias name to link
  [TARGETDATASET]  Target dataset name to link the alias to

FLAGS
  --force  Skip confirmation prompt when relinking existing alias

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to link dataset alias in (overrides CLI configuration)

DESCRIPTION
  Link a dataset alias to a dataset in the project

EXAMPLES
  Link an alias with interactive prompts

    $ sanity datasets alias link

  Link alias named "conference" with interactive dataset selection

    $ sanity datasets alias link conference

  Link alias "conference" to "conf-2025" dataset

    $ sanity datasets alias link conference conf-2025

  Force link without confirmation (skip relink prompt)

    $ sanity datasets alias link conference conf-2025 --force
```

## `sanity datasets alias unlink [ALIASNAME]`

Unlink a dataset alias from its dataset in the project

```
USAGE
  $ sanity datasets alias unlink [ALIASNAME] [-p <id>] [--force]

ARGUMENTS
  [ALIASNAME]  Dataset alias name to unlink

FLAGS
  --force  Skip confirmation prompt and unlink immediately

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to unlink dataset alias in (overrides CLI configuration)

DESCRIPTION
  Unlink a dataset alias from its dataset in the project

EXAMPLES
  Unlink an alias with interactive selection

    $ sanity datasets alias unlink

  Unlink alias "conference" with confirmation prompt

    $ sanity datasets alias unlink conference

  Unlink alias "conference" without confirmation prompt

    $ sanity datasets alias unlink conference --force
```

## `sanity datasets copy [SOURCE] [TARGET]`

Copy a dataset or manage copy jobs

```
USAGE
  $ sanity datasets copy [SOURCE] [TARGET] [-p <id>] [--limit <value> ] [--offset <value> ]
    [--skip-content-releases |  | [--attach <value> | --list | --detach | --skip-history]]

ARGUMENTS
  [SOURCE]  Name of the dataset to copy from
  [TARGET]  Name of the dataset to copy to

FLAGS
  --attach=<value>         Attach to the running copy process to show progress
  --detach                 Start the copy without waiting for it to finish
  --limit=<value>          Maximum number of jobs returned (default 10, max 1000)
  --list                   Lists all dataset copy jobs
  --offset=<value>         Start position in the list of jobs (default 0)
  --skip-content-releases  Don't copy content release documents to the target dataset
  --skip-history           Don't preserve document history on copy

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to copy dataset in (overrides CLI configuration)

DESCRIPTION
  Copy a dataset or manage copy jobs

EXAMPLES
  Interactively copy a dataset

    $ sanity datasets copy

  Copy from source-dataset (prompts for target)

    $ sanity datasets copy source-dataset

  Copy from source-dataset to target-dataset

    $ sanity datasets copy source-dataset target-dataset

  Copy without preserving document history (faster for large datasets)

    $ sanity datasets copy --skip-history source target

  Copy without content release documents

    $ sanity datasets copy --skip-content-releases source target

  Start copy job without waiting for completion

    $ sanity datasets copy --detach source target

  Attach to a running copy job to follow progress

    $ sanity datasets copy --attach <job-id>

  List all dataset copy jobs

    $ sanity datasets copy --list

  List copy jobs with pagination

    $ sanity datasets copy --list --offset 2 --limit 10
```

## `sanity datasets create [NAME]`

Create a new dataset for the project

```
USAGE
  $ sanity datasets create [NAME] [-p <id>] [--embeddings-projection <value> --embeddings] [--visibility
    custom|private|public]

ARGUMENTS
  [NAME]  Name of the dataset to create

FLAGS
  --embeddings                     Enable embeddings for this dataset
  --embeddings-projection=<value>  GROQ projection for embeddings indexing (e.g. "{ title, body }")
  --visibility=<option>            Set visibility for this dataset (custom/private/public)
                                   <options: custom|private|public>

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to create dataset in (overrides CLI configuration)

DESCRIPTION
  Create a new dataset for the project

EXAMPLES
  Interactively create a dataset

    $ sanity datasets create

  Create a dataset named "my-dataset"

    $ sanity datasets create my-dataset

  Create a private dataset named "my-dataset"

    $ sanity datasets create my-dataset --visibility private
```

## `sanity datasets delete DATASETNAME`

Delete a dataset from the project

```
USAGE
  $ sanity datasets delete DATASETNAME [-p <id>] [--force]

ARGUMENTS
  DATASETNAME  Dataset name to delete

FLAGS
  --force  Do not prompt for delete confirmation - forcefully delete

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete dataset from (overrides CLI configuration)

DESCRIPTION
  Delete a dataset from the project

EXAMPLES
  Delete a specific dataset

    $ sanity datasets delete my-dataset

  Delete a specific dataset without confirmation

    $ sanity datasets delete my-dataset --force
```

## `sanity datasets embeddings disable [DATASET]`

Disable embeddings for a dataset

```
USAGE
  $ sanity datasets embeddings disable [DATASET] [-p <id>]

ARGUMENTS
  [DATASET]  Dataset name to disable embeddings for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to disable embeddings for (overrides CLI configuration)

DESCRIPTION
  Disable embeddings for a dataset

EXAMPLES
  Disable embeddings for the production dataset

    $ sanity datasets embeddings disable production
```

## `sanity datasets embeddings enable [DATASET]`

Enable embeddings for a dataset

```
USAGE
  $ sanity datasets embeddings enable [DATASET] [-p <id>] [--projection <value>] [--wait]

ARGUMENTS
  [DATASET]  Dataset name to enable embeddings for

FLAGS
  --projection=<value>  GROQ projection defining which fields to embed (e.g. "{ title, body }")
  --wait                Wait for embeddings processing to complete before returning

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to enable embeddings for (overrides CLI configuration)

DESCRIPTION
  Enable embeddings for a dataset

EXAMPLES
  Enable embeddings for the production dataset

    $ sanity datasets embeddings enable production

  Enable embeddings with a specific projection

    $ sanity datasets embeddings enable production --projection "{ title, body }"

  Enable embeddings and wait for processing to complete

    $ sanity datasets embeddings enable production --wait
```

## `sanity datasets embeddings status [DATASET]`

Show embeddings settings and status for a dataset

```
USAGE
  $ sanity datasets embeddings status [DATASET] [-p <id>]

ARGUMENTS
  [DATASET]  The name of the dataset to check embeddings status for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to check embeddings status for (overrides CLI configuration)

DESCRIPTION
  Show embeddings settings and status for a dataset

EXAMPLES
  Show embeddings status for the production dataset

    $ sanity datasets embeddings status production
```

## `sanity datasets export [NAME] [DESTINATION]`

Export a dataset to a local gzipped tarball. Assets returning 401, 403, or 404 are excluded from the export.

```
USAGE
  $ sanity datasets export [NAME] [DESTINATION] [-p <id>] [--asset-concurrency <value>] [--mode stream|cursor]
    [--no-assets] [--no-compress] [--no-drafts] [--no-strict-asset-verification] [--overwrite] [--raw] [--types <value>]

ARGUMENTS
  [NAME]         Name of the dataset to export
  [DESTINATION]  Output destination file path

FLAGS
  --asset-concurrency=<value>     [default: 8] Concurrent number of asset downloads
  --mode=<option>                 [default: stream] Export mode ('cursor' is faster for large datasets but may miss
                                  concurrent changes)
                                  <options: stream|cursor>
  --no-assets                     Export only non-asset documents and remove references to image assets
  --no-compress                   Skips compressing tarball entries (still generates a gzip file)
  --no-drafts                     Export only published versions of documents
  --no-strict-asset-verification  Do not abort the export when an asset fails hash or content-length verification
  --overwrite                     Overwrite any file with the same name
  --raw                           Extract only documents, without rewriting asset references
  --types=<value>                 Defines which document types to export (comma-separated)

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to export dataset from (overrides CLI configuration)

DESCRIPTION
  Export a dataset to a local gzipped tarball. Assets returning 401, 403, or 404 are excluded from the export.

EXAMPLES
  Export dataset "moviedb" to localPath.tar.gz

    $ sanity datasets export moviedb localPath.tar.gz

  Export dataset without assets

    $ sanity datasets export moviedb assetless.tar.gz --no-assets

  Export raw documents without asset reference rewriting

    $ sanity datasets export staging staging.tar.gz --raw

  Export specific document types

    $ sanity datasets export staging staging.tar.gz --types products,shops

  Export dataset without aborting on asset verification failures

    $ sanity datasets export moviedb moviedb.tar.gz --no-strict-asset-verification
```

## `sanity datasets import SOURCE [TARGETDATASET]`

Import documents to a Sanity dataset

```
USAGE
  $ sanity datasets import SOURCE [TARGETDATASET] [--allow-assets-in-different-dataset] [--allow-failing-assets]
    [--allow-local-assets] [--allow-private-asset-urls] [--allow-replacement-characters] [--allow-system-documents]
    [--asset-concurrency <value>] [-d <name>] [--missing | --replace] [-p <id>] [--replace-assets]
    [--skip-cross-dataset-references] [-t <value>]

ARGUMENTS
  SOURCE           Source file (use "-" for stdin)
  [TARGETDATASET]  Target dataset (prefer --dataset flag instead)

FLAGS
  -d, --dataset=<name>                     Dataset to import to
  -t, --token=<value>                      [env: SANITY_IMPORT_TOKEN] Token to authenticate with
      --allow-assets-in-different-dataset  Allow asset documents to reference different project/dataset
      --allow-failing-assets               Skip assets that cannot be fetched/uploaded
      --allow-local-assets                 Allow a trusted local import to use assets outside the input directory or
                                           archive
      --allow-private-asset-urls           Use the default network transport for trusted import data, including private
                                           addresses
      --allow-replacement-characters       Allow unicode replacement characters in imported documents
      --allow-system-documents             Imports system documents
      --asset-concurrency=<value>          Number of parallel asset imports
      --missing                            Skip documents that already exist
      --replace                            Replace documents with the same IDs
      --replace-assets                     Skip reuse of existing assets
      --skip-cross-dataset-references      Skips references to other datasets

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to import to (overrides CLI configuration)

DESCRIPTION
  Import documents to a Sanity dataset

EXAMPLES
  Import "./my-dataset.ndjson" into dataset "staging"

    $ sanity datasets import -d staging my-dataset.ndjson

  Import into dataset "test" from stdin

    cat my-dataset.ndjson | sanity datasets import -d test -

  Import with explicit project ID (overrides CLI configuration)

    $ sanity datasets import -p projectId -d staging my-dataset.ndjson

  Import with an explicit token (e.g. for CI/CD)

    $ sanity datasets import -d staging -t someSecretToken my-dataset.ndjson
```

## `sanity datasets list`

List datasets for the project

```
USAGE
  $ sanity datasets list [--json] [-p <id>]

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list datasets for (overrides CLI configuration)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List datasets for the project

EXAMPLES
  List datasets for the project

    $ sanity datasets list

  List datasets and aliases in JSON format

    $ sanity datasets list --json

  List datasets for a specific project

    $ sanity datasets list --project abc123
```

## `sanity datasets visibility get DATASET`

Get the visibility of a dataset

```
USAGE
  $ sanity datasets visibility get DATASET [-p <id>]

ARGUMENTS
  DATASET  The name of the dataset to get visibility for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to get dataset visibility for (overrides CLI configuration)

DESCRIPTION
  Get the visibility of a dataset

EXAMPLES
  Check the visibility of a dataset

    $ sanity datasets visibility get my-dataset
```

## `sanity datasets visibility set DATASET MODE`

Set the visibility of a dataset

```
USAGE
  $ sanity datasets visibility set DATASET MODE [-p <id>]

ARGUMENTS
  DATASET  The name of the dataset to set visibility for
  MODE     (public|private) The visibility mode to set

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to set dataset visibility for (overrides CLI configuration)

DESCRIPTION
  Set the visibility of a dataset

EXAMPLES
  Make a dataset private

    $ sanity datasets visibility set my-dataset private

  Make a dataset public

    $ sanity datasets visibility set my-dataset public
```

## `sanity debug`

Print diagnostic info for troubleshooting. Run sanity whoami to check your sign-in status.

```
USAGE
  $ sanity debug [--secrets] [--verbose]

FLAGS
  --secrets  Show the auth token in an interactive terminal
  --verbose  Show full error details including stack traces

DESCRIPTION
  Print diagnostic info for troubleshooting. Run sanity whoami to check your sign-in status.

EXAMPLES
  $ sanity debug
```

## `sanity deploy [SOURCEDIR]`

Builds and deploys Sanity Studio or application to Sanity hosting

```
USAGE
  $ sanity deploy [SOURCEDIR] [-j] [--auto-updates] [--build] [--create | --external | --url <value>]
    [--dry-run] [--minify] [--schema-required] [--source-maps] [--title <value>] [--verbose] [-y]

ARGUMENTS
  [SOURCEDIR]  Source directory

FLAGS
  -j, --json               Output the result as JSON
  -y, --yes                Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults
      --[no-]auto-updates  Automatically update the studio to the latest version
      --[no-]build         Build the studio before deploying (use --no-build to deploy existing `dist/` output)
      --create             Create a new App SDK app, even if the organization has other apps
      --dry-run            Report what would be deployed without uploading or creating anything
      --external           Register an externally hosted studio
      --[no-]minify        Minify built JavaScript (use --no-minify to skip for faster builds)
      --schema-required    Fail if schema deployment fails
      --source-maps        Enable source maps for built bundles (increases size of bundle)
      --title=<value>      Title for a newly created application or studio. For apps, use --create to select creation
                           when the organization already has apps
      --url=<value>        Studio URL for deployment. For external deploys, the full URL. For hosted studios, the
                           hostname (e.g. "my-studio" or "my-studio.sanity.studio")
      --verbose            Enable verbose logging

DESCRIPTION
  Builds and deploys Sanity Studio or application to Sanity hosting

EXAMPLES
  Build and deploy the studio to Sanity hosting

    $ sanity deploy

  Deploys non-minified build with source maps

    $ sanity deploy --no-minify --source-maps

  Fail fast on schema store fails - for when other services rely on the stored schema

    $ sanity deploy --schema-required

  Register an externally hosted studio (studioHost contains full URL)

    $ sanity deploy --external

  Register an externally hosted studio, served from the provided origin

    $ sanity deploy --external --url https://apps.example.com

  Create and deploy an App SDK app without prompts. Save application.id as deployment.appId, then omit --create on
  later deploys

    $ sanity deploy --create --title "My App" --yes --json

  Preview a new App SDK deployment without creating or uploading anything

    $ sanity deploy --create --title "My App" --dry-run --json

  Deploy a studio without prompts using its hostname

    $ sanity deploy --url my-studio --yes
```

## `sanity dev`

Start a local development server with live reloading

```
USAGE
  $ sanity dev [-j] [--auto-updates] [--host <value>] [--load-in-dashboard] [--port <value>] [--studio
    <resource-name>]

FLAGS
  -j, --json                    Output the result as JSON
      --[no-]auto-updates       Automatically update Sanity Studio dependencies
      --host=<value>            Local network interface to listen on (default: localhost)
      --[no-]load-in-dashboard  Load the app/studio in the Sanity dashboard
      --port=<value>            TCP port to start server on (default: 3333)
      --studio=<resource-name>  Select a Studio by its Blueprint resource name

DESCRIPTION
  Start a local development server with live reloading

EXAMPLES
  $ sanity dev --host=0.0.0.0

  $ sanity dev --port=1942

  $ sanity dev --load-in-dashboard

  $ sanity dev --json
```

## `sanity docs browse`

Open Sanity docs in your browser

```
USAGE
  $ sanity docs browse

DESCRIPTION
  Open Sanity docs in your browser
```

## `sanity docs read PATH`

Read an article in terminal

```
USAGE
  $ sanity docs read PATH [--web]

ARGUMENTS
  PATH  Path or URL to article, found in search results and docs content as links

FLAGS
  --web  Open in a web browser

DESCRIPTION
  Read an article in terminal

EXAMPLES
  Read as markdown in terminal

    $ sanity docs read /docs/studio/installation

  Read using full URL

    $ sanity docs read https://www.sanity.io/docs/studio/installation

  Open in web browser

    $ sanity docs read /docs/studio/installation --web

  Open using full URL in web browser

    $ sanity docs read https://www.sanity.io/docs/studio/installation -w
```

## `sanity docs search QUERY`

Search Sanity docs

```
USAGE
  $ sanity docs search QUERY [--limit <value>]

ARGUMENTS
  QUERY  Search query for documentation

FLAGS
  --limit=<value>  [default: 10] Maximum number of results to return

DESCRIPTION
  Search Sanity docs

EXAMPLES
  Search for documentation about schemas

    $ sanity docs search schema

  Search with phrase

    $ sanity docs search "groq functions"

  Limit search results

    $ sanity docs search "deployment" --limit=5
```

## `sanity doctor [CHECKS]`

Run diagnostics on your Sanity project

```
USAGE
  $ sanity doctor [CHECKS...] [-j]

ARGUMENTS
  [CHECKS...]  Checks to enable (defaults to all). Valid: cli

FLAGS
  -j, --json  Output results as JSON

DESCRIPTION
  Run diagnostics on your Sanity project

EXAMPLES
  $ sanity doctor

  Output results as JSON

    $ sanity doctor --json

  Only run CLI-related diagnostics

    $ sanity doctor cli
```

## `sanity documents create [FILE]`

Create one or more documents

```
USAGE
  $ sanity documents create [FILE] [-p <id>] [-d <name>] [--id <value>] [--json5] [--missing] [--replace] [--watch]

ARGUMENTS
  [FILE]  JSON file to create document(s) from

FLAGS
  --id=<value>  Specify a document ID to use. Will fetch remote document ID and populate editor.
  --json5       Use JSON5 file type to allow a "simplified" version of JSON
  --missing     On duplicate document IDs, don't modify the target document(s)
  --replace     On duplicate document IDs, replace existing document with specified document(s)
  --watch       Write the documents whenever the target file or buffer changes

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to create document(s) in (overrides CLI configuration)
  -p, --project=<id>    Project ID to create document(s) in (overrides CLI configuration)

DESCRIPTION
  Create one or more documents

EXAMPLES
  Create the document specified in "myDocument.json"

    $ sanity documents create myDocument.json

  Open configured $EDITOR and create the specified document(s)

    $ sanity documents create

  Fetch document with the ID "myDocId" and open configured $EDITOR with the current document content (if any). Replace
  document with the edited version when the editor closes

    $ sanity documents create --id myDocId --replace

  Open configured $EDITOR and replace the document with the given content on each save. Use JSON5 file extension and
  parser for simplified syntax.

    $ sanity documents create --id myDocId --watch --replace --json5

  Create documents in a specific project

    $ sanity documents create myDocument.json --project abc123
```

## `sanity documents delete ID [IDS]`

Delete one or more documents from the project's configured dataset

```
USAGE
  $ sanity documents delete ID... [IDS...] [-p <id>] [-d <name>]

ARGUMENTS
  ID...     Document ID to delete
  [IDS...]  Additional document IDs to delete

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to delete from (overrides CLI configuration)
  -p, --project=<id>    Project ID to delete from (overrides CLI configuration)

DESCRIPTION
  Delete one or more documents from the project's configured dataset

EXAMPLES
  Delete the document with the ID "myDocId"

    $ sanity documents delete myDocId

  ID wrapped in double or single quote works equally well

    $ sanity documents delete 'myDocId'

  Delete document with ID "someDocId" from dataset "blog"

    $ sanity documents delete --dataset=blog someDocId

  Delete the document with ID "doc1" and "doc2"

    $ sanity documents delete doc1 doc2

  Delete a document from a specific project

    $ sanity documents delete myDocId --project abc123
```

## `sanity documents get DOCUMENTID`

Get and print a document by ID

```
USAGE
  $ sanity documents get DOCUMENTID [-p <id>] [-d <name>] [--pretty]

ARGUMENTS
  DOCUMENTID  Document ID to retrieve

FLAGS
  --pretty  Colorize JSON output

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to get document from (overrides CLI configuration)
  -p, --project=<id>    Project ID to get document from (overrides CLI configuration)

DESCRIPTION
  Get and print a document by ID

EXAMPLES
  Get the document with ID "myDocId"

    $ sanity documents get myDocId

  Get document with colorized JSON output

    $ sanity documents get myDocId --pretty

  Get document from a specific dataset

    $ sanity documents get myDocId --dataset production

  Get a document from a specific project

    $ sanity documents get myDocId --project abc123
```

## `sanity documents query QUERY`

Query for documents

```
USAGE
  $ sanity documents query QUERY [-p <id>] [-d <name>] [--anonymous] [--api-version <value>] [--pretty]

ARGUMENTS
  QUERY  GROQ query to run against the dataset

FLAGS
  --anonymous            Send the query without any authorization token
  --api-version=<value>  API version to use (defaults to 2025-08-15)
  --pretty               Colorize JSON output

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to query. Can also be set with SANITY_CLI_DATASET (overrides CLI configuration)
  -p, --project=<id>    Project ID to query. Can also be set with SANITY_CLI_PROJECT_ID (overrides CLI configuration)

DESCRIPTION
  Query for documents

EXAMPLES
  Fetch 5 documents of type "movie"

    $ sanity documents query '*[_type == "movie"][0..4]'

  Fetch title of the oldest movie in the dataset named "staging"

    $ sanity documents query '*[_type == "movie"]|order(releaseDate asc)[0]{title}' --dataset staging

  Use API version v2021-06-07 and do a query

    $ sanity documents query '*[_id == "header"] { "headerText": pt::text(body) }' --api-version v2021-06-07

  Query documents in a specific project and dataset

    $ sanity documents query '*[_type == "post"]' --project abc123 --dataset production

  Query a dataset by project resource name in the linked Blueprint Stack

    $ sanity documents query '*[_type == "post"]' --blueprints --project editorial --dataset production
```

## `sanity documents validate`

Validate documents in a dataset against the studio schema

```
USAGE
  $ sanity documents validate [-p <id>] [-d <name>] [--file <value>] [--format json|ndjson|pretty] [--level
    error|warning|info] [--max-custom-validation-concurrency <value>] [--max-fetch-concurrency <value>] [--workspace
    <value>] [-y]

FLAGS
  -d, --dataset=<name>                             Override the dataset used. By default, this is derived from the given
                                                   workspace
  -p, --project=<id>                               Override the project ID used. By default, this is derived from the
                                                   given workspace
  -y, --yes                                        Skips the first confirmation prompt
      --file=<value>                               Path to an NDJSON file or tar archive containing an NDJSON file
                                                   (optionally gzip-compressed)
      --format=<option>                            The output format used to print the found validation markers and
                                                   report progress
                                                   <options: json|ndjson|pretty>
      --level=<option>                             [default: warning] The minimum level reported. Defaults to warning
                                                   <options: error|warning|info>
      --max-custom-validation-concurrency=<value>  [default: 5] Specify how many custom validators can run concurrently
      --max-fetch-concurrency=<value>              [default: 25] Specify how many `client.fetch` requests are allowed to
                                                   run concurrently
      --workspace=<value>                          The name of the workspace to use when downloading and validating all
                                                   documents

DESCRIPTION
  Validate documents in a dataset against the studio schema

EXAMPLES
  Validates all documents in a Sanity project with more than one workspace

    $ sanity documents validate --workspace default

  Override the dataset specified in the workspace

    $ sanity documents validate --workspace default --dataset staging

  Save the results of the report into a file

    $ sanity documents validate --yes > report.txt

  Report out info level validation markers too

    $ sanity documents validate --level info

  Validate documents in a specific project and dataset

    $ sanity documents validate --project abc123 --dataset production
```

## `sanity exec SCRIPT`

Executes a script within the Sanity Studio context

```
USAGE
  $ sanity exec SCRIPT... [--mock-browser-env] [--with-user-token]

ARGUMENTS
  SCRIPT...  Path to the script to execute

FLAGS
  --mock-browser-env  Mock a browser environment with jsdom
  --with-user-token   Include your auth token in getCliClient()

DESCRIPTION
  Executes a script within the Sanity Studio context

EXAMPLES
  Run the script at some/script.js in Sanity context

    $ sanity exec some/script.js

  Run the script at migrations/fullname.ts and configure `getCliClient()` from `sanity/cli` to include the current
  user's token

    $ sanity exec migrations/fullname.ts --with-user-token

  Run the script at scripts/browserScript.js in a mock browser environment

    $ sanity exec scripts/browserScript.js --mock-browser-env

  Pass arbitrary arguments to scripts by separating them with a `--`. Arguments are available in `process.argv` as
  they would in regular node scripts (eg the following command would yield a `process.argv` of: `['/path/to/node',
  '/path/to/myscript.js', '--dry-run', 'positional-argument']`)

    $ sanity exec --mock-browser-env myscript.js -- --dry-run positional-argument
```

## `sanity functions add`

Add a Function to your Blueprint

```
USAGE
  $ sanity functions add [--json] [--example <value> | -n <value> | --trigger
    pub-sub|document-create|document-publish|document-update|document-delete|media-library-asset-create|media-library-as
    set-update|media-library-asset-delete|sync-tag-invalidate|scheduled-function... | --durable | --language ts|js |
    --javascript | --helpers | --installer skip|npm|pnpm|yarn | -i]

FLAGS
  -i, --install              Shortcut for --installer npm
  -n, --name=<value>         Name of the Function to add
      --durable              Creates a durable function. See why you might want to use a durable function at
                             https://www.sanity.io/docs/functions/durable-functions
      --example=<value>      Example to use for the Function
      --[no-]helpers         Add helpers to the new Function
      --installer=<option>   How to install the @sanity/functions helpers
                             <options: skip|npm|pnpm|yarn>
      --javascript           Use JavaScript instead of TypeScript
      --json                 Format output as json
      --language=<option>    [default: ts] Language of the new Function
                             <options: ts|js>
      --trigger=<option>...  Event that can trigger a Function
                             <options: pub-sub|document-create|document-publish|document-update|document-delete|media-li
                             brary-asset-create|media-library-asset-update|media-library-asset-delete|sync-tag-invalidat
                             e|scheduled-function>

DESCRIPTION
  Add a Function to your Blueprint

  Scaffolds a new Function in the functions/ folder and templates a resource for your Blueprint manifest.

  Functions are serverless handlers triggered by document, live content, schedules or media-library events (create,
  update, delete, publish) or by invoking them directly.

  After adding, use 'functions dev' to test locally, then 'blueprints deploy' to publish.

EXAMPLES
  $ sanity functions add

  $ sanity functions add --helpers

  $ sanity functions add --name my-function

  $ sanity functions add --name my-function --trigger document-create

  $ sanity functions add --name my-function --trigger document-create --durable --lang js
```

## `sanity functions dev`

Start the Sanity Function emulator

```
USAGE
  $ sanity functions dev [--json] [-h <value>] [-p <value>] [-t <value>]

FLAGS
  -h, --host=<value>     The local network interface at which to listen. [default: "localhost"]
  -p, --port=<value>     TCP port to start emulator on. [default: 8080]
  -t, --timeout=<value>  Maximum execution time for all functions, in seconds. Takes precedence over function-specific
                         `timeout`
      --json             Format output as json

DESCRIPTION
  Start the Sanity Function emulator

  Runs a local, web-based development server to test your functions before deploying.

  Open the emulator in your browser to interactively test your functions with the payload editor.

  Optionally, set the host and port with the --host and --port flags. The live-reload WebSocket server shares this host
  and port. Function timeout can be configured with the --timeout flag.

  To invoke a function with the CLI, use 'functions test'.

EXAMPLES
  $ sanity functions dev --host 127.0.0.1 --port 3333

  $ sanity functions dev --timeout 60
```

## `sanity functions env add NAME KEY VALUE`

Add or set an environment variable for a deployed function

```
USAGE
  $ sanity functions env add NAME KEY VALUE [--json] [--stack <value>]

ARGUMENTS
  NAME   The name of the Sanity Function
  KEY    The name of the environment variable
  VALUE  The value of the environment variable

FLAGS
  --json           Format output as json
  --stack=<value>  Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Add or set an environment variable for a deployed function

  Sets an environment variable in a deployed Sanity Function. If the variable already exists, its value is updated.

  Environment variables are useful for API keys, configuration values, and other secrets that shouldn't be hardcoded.
  Changes take effect on the next function invocation.

EXAMPLES
  $ sanity functions env add MyFunction API_URL https://api.example.com/

  $ sanity functions env add --stack <name-or-id> MyFunction API_URL https://api.example.com/
```

## `sanity functions env list NAME`

List environment variables for a deployed function

```
USAGE
  $ sanity functions env list NAME [--json] [--stack <value>]

ARGUMENTS
  NAME  The name of the Sanity Function

FLAGS
  --json           Format output as json
  --stack=<value>  Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  List environment variables for a deployed function

  Displays all environment variables (keys only) configured in a deployed Sanity Function.

  Use 'functions env add' to set variables or 'functions env remove' to delete them.

EXAMPLES
  $ sanity functions env list MyFunction

  $ sanity functions env list --stack <name-or-id> MyFunction
```

## `sanity functions env remove NAME KEY`

Remove an environment variable from a deployed function

```
USAGE
  $ sanity functions env remove NAME KEY [--json] [--stack <value>]

ARGUMENTS
  NAME  The name of the Sanity Function
  KEY   The name of the environment variable

FLAGS
  --json           Format output as json
  --stack=<value>  Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Remove an environment variable from a deployed function

  Deletes an environment variable from a deployed Sanity Function. The change takes effect on the next function
  invocation.

  Use 'functions env list' to see current variables before removing.

EXAMPLES
  $ sanity functions env remove MyFunction API_URL

  $ sanity functions env remove --stack <name-or-id> MyFunction API_URL
```

## `sanity functions logs [NAME]`

Retrieve or delete logs for a Sanity Function

```
USAGE
  $ sanity functions logs [NAME] [--stack <value>] [-u] [-f [-d | -l <value> | --json]] [-w | ]

ARGUMENTS
  [NAME]  The name of the Sanity Function

FLAGS
  -d, --delete         Delete all logs for the function
  -f, --force          Skip confirmation for deleting logs
  -l, --limit=<value>  [default: 50] Total number of log entries to retrieve
  -u, --utc            Show dates in UTC time zone
  -w, --watch          Watch for new logs (streaming mode)
      --json           Format output as json
      --stack=<value>  Stack name or ID to use instead of the locally configured Stack

DESCRIPTION
  Retrieve or delete logs for a Sanity Function

  Fetches execution logs from a deployed function, useful for debugging production issues or monitoring activity.

  Use --watch (-w) to stream logs in real-time. Use --delete to clear all logs for a function (requires confirmation
  unless --force is specified).

EXAMPLES
  $ sanity functions logs <name>

  $ sanity functions logs <name> --json

  $ sanity functions logs <name> --limit 100

  $ sanity functions logs <name> --delete
```

## `sanity functions test [NAME]`

Invoke a local Sanity Function

```
USAGE
  $ sanity functions test [NAME] [--json] [--data-before <value> | [-d <value> | -f <value> | --document-id <value>]
    |  |  | --file-before <value> | --file-after <value> | --document-id-before <value> | --document-id-after <value>]
    [--data-after <value> |  |  |  |  |  |  | ] [-e create|update|delete] [-t <value>] [-a <value>] [--with-user-token]
    [--media-library-id <value> | [--project-id <value> | --organization-id <value>] | --dataset <value>] [--no-wait]

ARGUMENTS
  [NAME]  The name of the Sanity Function

FLAGS
  -a, --api=<value>                 Sanity API Version to use
  -d, --data=<value>                Data to send to the function
  -e, --event=<option>              Type of event (create, update, delete)
                                    <options: create|update|delete>
  -f, --file=<value>                Read data from file and send to the function
  -t, --timeout=<value>             Execution timeout value in seconds
      --data-after=<value>          Current document
      --data-before=<value>         Original document
      --dataset=<value>             The Sanity dataset to use
      --document-id=<value>         Document to fetch and send to function
      --document-id-after=<value>   Current document
      --document-id-before=<value>  Original document
      --file-after=<value>          Current document
      --file-before=<value>         Original document
      --json                        Format output as json
      --media-library-id=<value>    Sanity Media Library ID to use
      --no-wait                     Skip durable wait delays instead of sleeping
      --organization-id=<value>     Sanity organization ID used to scope Blueprint and Stack
      --project-id=<value>          Sanity project ID used to scope Blueprint and Stack
      --with-user-token             Prime access token from CLI config

DESCRIPTION
  Invoke a local Sanity Function

  Executes a function locally with the provided payload, simulating how it would run when deployed. Use this to test
  your function logic before deploying.

  Provide test data via --data (inline JSON), --file (JSON file), or --document-id (fetch from Sanity). For update
  events, use the before/after flag pairs to simulate document changes.

EXAMPLES
  $ sanity functions test <name> --data '{ "id": 1 }'

  $ sanity functions test <name> --file 'payload.json'

  $ sanity functions test <name> --data '{ "id": 1 }' --timeout 60

  $ sanity functions test <name> --event update --data-before '{ "title": "before" }' --data-after '{ "title": "after" }'
```

## `sanity graphql deploy`

Deploy a GraphQL API from the current Sanity schema

```
USAGE
  $ sanity graphql deploy [--api <value>...] [-d <name>] [--dry-run] [--force] [--generation gen1|gen2|gen3]
    [--non-null-document-fields] [--playground] [-p <id>] [--tag <value>] [--with-union-cache] [-y]

FLAGS
  -d, --dataset=<name>            Deploy API for the given dataset
  -y, --yes                       Run unattended and confirm target or flag overrides. Use --force to accept breaking
                                  schema changes.
      --api=<value>...            Only deploy API with this ID (can be specified multiple times)
      --dry-run                   Validate defined GraphQL APIs, check for breaking changes, skip deploy
      --force                     Deploy without confirming breaking changes (also confirms Classic flag overrides)
      --generation=<option>       API generation to deploy (defaults to "gen3")
                                  <options: gen1|gen2|gen3>
      --non-null-document-fields  Use non-null document fields (_id, _type etc)
      --[no-]playground           Enable GraphQL playground for easier debugging
      --tag=<value>               Deploy API(s) to given tag (defaults to "default")
      --with-union-cache          Cache union types (faster for schemas with many self-references)

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to deploy GraphQL APIs to (overrides CLI configuration)

DESCRIPTION
  Deploy a GraphQL API from the current Sanity schema

EXAMPLES
  Deploy all defined GraphQL APIs

    $ sanity graphql deploy

  Validate defined GraphQL APIs, check for breaking changes, skip deploy

    $ sanity graphql deploy --dry-run

  Deploy only the GraphQL APIs with the IDs "staging" and "ios"

    $ sanity graphql deploy --api staging --api ios

  Deploy all defined GraphQL APIs, overriding any playground setting

    $ sanity graphql deploy --playground
```

## `sanity graphql list`

List deployed GraphQL endpoints for the project

```
USAGE
  $ sanity graphql list [-p <id>]

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list GraphQL endpoints for (overrides CLI configuration)

DESCRIPTION
  List deployed GraphQL endpoints for the project

EXAMPLES
  List GraphQL endpoints for the project

    $ sanity graphql list

  List GraphQL endpoints for a specific project

    $ sanity graphql list --project abc123
```

## `sanity graphql undeploy`

Remove a deployed GraphQL API

```
USAGE
  $ sanity graphql undeploy [--api <value> | -p <id>] [-d <name>] [--force] [--tag <value>]

FLAGS
  --api=<value>  Undeploy API with this ID
  --force        Skip confirmation prompt
  --tag=<value>  [default: default] Tag to undeploy GraphQL API from

OVERRIDE FLAGS
  -d, --dataset=<name>  Dataset to undeploy GraphQL API from (overrides CLI configuration)
  -p, --project=<id>    Project ID to undeploy GraphQL API from (overrides CLI configuration)

DESCRIPTION
  Remove a deployed GraphQL API

EXAMPLES
  Undeploy GraphQL API for current project and dataset

    $ sanity graphql undeploy

  Undeploy API with ID "ios"

    $ sanity graphql undeploy --api ios

  Undeploy GraphQL API for staging dataset

    $ sanity graphql undeploy --dataset staging

  Undeploy GraphQL API for staging dataset with "next" tag

    $ sanity graphql undeploy --dataset staging --tag next

  Undeploy GraphQL API without confirmation prompt

    $ sanity graphql undeploy --force

  Undeploy GraphQL API for a specific project and dataset

    $ sanity graphql undeploy --project abc123 --dataset production
```

## `sanity help [COMMAND]`

Display help for sanity.

```
USAGE
  $ sanity help [COMMAND...] [-n]

ARGUMENTS
  [COMMAND...]  Command to show help for.

FLAGS
  -n, --nested-commands  Include all nested commands in the output.

DESCRIPTION
  Display help for sanity.
```

## `sanity hooks attempt ATTEMPTID`

Print details of a given webhook delivery attempt

```
USAGE
  $ sanity hooks attempt ATTEMPTID [-p <id>]

ARGUMENTS
  ATTEMPTID  The delivery attempt ID to get details for

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to view webhook attempt for (overrides CLI configuration)

DESCRIPTION
  Print details of a given webhook delivery attempt

EXAMPLES
  Print details of webhook delivery attempt with ID abc123

    $ sanity hooks attempt abc123

  Get attempt details for a specific project

    $ sanity hooks attempt abc123 --project projectId
```

## `sanity hooks create`

Create a new webhook for the project

```
USAGE
  $ sanity hooks create [-p <id>]

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to create webhook for (overrides CLI configuration)

DESCRIPTION
  Create a new webhook for the project

EXAMPLES
  Create a new webhook for the project

    $ sanity hooks create

  Create a webhook for a specific project

    $ sanity hooks create --project abc123
```

## `sanity hooks delete [NAME]`

Delete a webhook from the project

```
USAGE
  $ sanity hooks delete [NAME] [-p <id>]

ARGUMENTS
  [NAME]  Name of webhook to delete (will prompt if not provided)

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete webhook from (overrides CLI configuration)

DESCRIPTION
  Delete a webhook from the project

EXAMPLES
  Interactively select and delete a webhook

    $ sanity hooks delete

  Delete a specific webhook by name

    $ sanity hooks delete my-hook

  Delete a webhook from a specific project

    $ sanity hooks delete --project abc123
```

## `sanity hooks list`

List webhooks for the project

```
USAGE
  $ sanity hooks list [-p <id>]

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list webhooks for (overrides CLI configuration)

DESCRIPTION
  List webhooks for the project

EXAMPLES
  List webhooks for the project

    $ sanity hooks list

  List webhooks for a specific project

    $ sanity hooks list --project abc123
```

## `sanity hooks logs [NAME]`

Show log entries for project webhooks

```
USAGE
  $ sanity hooks logs [NAME] [-p <id>] [--detailed]

ARGUMENTS
  [NAME]  Name of the webhook to show logs for

FLAGS
  --detailed  Include detailed payload and attempts

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to view webhook logs for (overrides CLI configuration)

DESCRIPTION
  Show log entries for project webhooks

EXAMPLES
  Show log entries for project webhooks

    $ sanity hooks logs

  Show log entries for a specific webhook by name

    $ sanity hooks logs [NAME]

  Show log entries for a specific project

    $ sanity hooks logs --project abc123
```

## `sanity init [flags]`

Initialize a new Sanity Studio, project and/or app

```
USAGE
  $ sanity init [flags]

FLAGS
  -p, --project=<id>               Project ID to use for the studio
  -y, --yes                        Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults
      --[no-]auto-updates          Enable auto updates of studio versions
      --bare                       Print project details without scaffolding a Studio. Use --temporary-project --bare
                                   --json for claim details.
      --coupon=<code>              Optionally select a coupon for a new project (cannot be used with --project-plan)
      --dashboard                  Set up the project to run in the Sanity Dashboard (beta)
      --dataset=<name>             Dataset name for the studio
      --dataset-default            Set up a project with a public dataset named "production"
      --env=<filename>             Write environment variables to file
      --[no-]git=<message>         Specify a commit message for initial commit, or disable git init
      --[no-]import-dataset        Import template sample dataset
      --[no-]install               Install dependencies after scaffolding
      --instructions               Print the setup guide for AI agents without creating a project or files
      --[no-]mcp                   Enable AI editor integration (MCP) setup
      --organization=<id>          Organization ID to use for the project (required for unattended project creation)
      --output-path=<path>         Path to write studio project to
      --[no-]overwrite-files       Overwrite existing files
      --package-manager=<manager>  Specify which package manager to use [allowed: npm, yarn, pnpm]
      --project-name=<name>        Create a new project with the given name
      --project-plan=<name>        Optionally select a plan for a new project
      --provider=<provider>        Login provider to use
      --[no-]skills                Install Sanity agent skills globally for detected AI editors
      --skip-project               Set up the Studio without a project or account, and connect a project later (built-in
                                   Studio templates only)
      --template=<template>        Project template to use [default: "clean"]
      --temporary-project          Create a temporary project without an account, which you claim within 72 hours to
                                   keep (built-in Studio templates only)
      --[no-]typescript            Enable TypeScript support
      --visibility=<mode>          Visibility mode for dataset

GLOBAL FLAGS
  --json  Format output as json.

NEXT.JS FLAGS
  --[no-]nextjs-add-config-files  Add config files to Next.js project
  --[no-]nextjs-append-env        Append project ID and dataset to .env file
  --[no-]nextjs-embed-studio      Embed the Studio in Next.js application
  --with-nextjs                   Create a Studio in ./sanity with --temporary-project. Add a Next.js website in ./web
                                  unless an app already exists.

DESCRIPTION
  Initialize a new Sanity Studio, project and/or app

EXAMPLES
  $ sanity init

  Set up a Studio and website without an account

    $ sanity init --temporary-project --with-nextjs --yes

  Create a temporary project and print its claim details as JSON

    $ sanity init --temporary-project --bare --json

  Initialize a new project with a public dataset named "production"

    $ sanity init --dataset-default

  Initialize a project with the given project ID and dataset to the given path

    $ sanity init -y --project abc123 --dataset production --output-path ~/myproj

  Initialize a project with the given project ID and dataset using the moviedb template to the given path

    $ sanity init -y --project abc123 --dataset staging --template moviedb --output-path .

  Create a brand new project with name "Movies Unlimited"

    $ sanity init -y --project-name "Movies Unlimited" --dataset moviedb --visibility private --template moviedb \
      --output-path /Users/espenh/movies-unlimited
```

## `sanity install [PACKAGES]`

Install dependencies for the Sanity Studio project

```
USAGE
  $ sanity install [PACKAGES...]

ARGUMENTS
  [PACKAGES...]  Packages to install

DESCRIPTION
  Install dependencies for the Sanity Studio project

EXAMPLES
  $ sanity install

  $ sanity install @sanity/vision

  $ sanity install some-package another-package
```

## `sanity learn`

Open Sanity Learn in your browser

```
USAGE
  $ sanity learn

DESCRIPTION
  Open Sanity Learn in your browser
```

## `sanity login`

Log in to your Sanity account

```
USAGE
  $ sanity login [--with-token | --provider <providerId> | --sso <slug>] [--open] [--sso-provider <name> ]

FLAGS
  --with-token             Read token from standard input
  --[no-]open              Open a browser window to log in (`--no-open` only prints URL)
  --provider=<providerId>  Log in using a provider ID (google, github, sanity, vercel)
  --sso=<slug>             Log in using Single Sign-On, using the given organization slug
  --sso-provider=<name>    Select a specific SSO provider by name (use with --sso)

DESCRIPTION
  Log in to your Sanity account

EXAMPLES
  Log in using default settings

    $ sanity login

  Log in using a token from standard input

    $ sanity login --with-token < token.txt

  Login with GitHub provider, but do not open a browser window automatically

    $ sanity login --provider github --no-open

  Log in using Single Sign-On with the "my-organization" slug

    $ sanity login --sso my-organization

  Log in using a specific SSO provider within an organization

    $ sanity login --sso my-organization --sso-provider "Okta SSO"
```

## `sanity logout`

Log out of the current session

```
USAGE
  $ sanity logout

DESCRIPTION
  Log out of the current session
```

## `sanity manage`

Open project settings in your browser

```
USAGE
  $ sanity manage [--print-url]

FLAGS
  --print-url  Print the Dashboard URL without opening a browser

DESCRIPTION
  Open project settings in your browser
```

## `sanity manifest extract`

Extract studio configuration as JSON manifest files.

```
USAGE
  $ sanity manifest extract [--path <value>]

FLAGS
  --path=<value>  [default: dist/static] Optional path to specify destination directory of the manifest files

DESCRIPTION
  Extract studio configuration as JSON manifest files.

  Note: This command is experimental and subject to change. It is currently intended for use with Create only.

EXAMPLES
  Extracts manifests

    $ sanity manifest extract

  Extracts manifests into /public/static

    $ sanity manifest extract --path /public/static
```

## `sanity mcp configure`

Configure Sanity MCP server for AI editors (Antigravity, Claude Code, Cline, Codex CLI, Cursor, Gemini CLI, GitHub Copilot CLI, MCPorter, OpenCode, Pi, VS Code, VS Code Insiders, Zed)

```
USAGE
  $ sanity mcp configure

DESCRIPTION
  Configure Sanity MCP server for AI editors (Antigravity, Claude Code, Cline, Codex CLI, Cursor, Gemini CLI, GitHub
  Copilot CLI, MCPorter, OpenCode, Pi, VS Code, VS Code Insiders, Zed)

EXAMPLES
  Configure Sanity MCP server for detected AI editors

    $ sanity mcp configure
```

## `sanity media create-aspect`

Create a new aspect definition file

```
USAGE
  $ sanity media create-aspect [--name <value>] [--title <value>]

FLAGS
  --name=<value>   Aspect name. Defaults to the title in camel case
  --title=<value>  Aspect title

DESCRIPTION
  Create a new aspect definition file

EXAMPLES
  Create a new aspect definition file

    $ sanity media create-aspect
```

## `sanity media delete-aspect ASPECTNAME`

Delete an aspect definition

```
USAGE
  $ sanity media delete-aspect ASPECTNAME [-p <id>] [--media-library-id <value>] [-y]

ARGUMENTS
  ASPECTNAME  Name of the aspect to delete

FLAGS
  -y, --yes                       Run without prompts and confirm deletion
      --media-library-id=<value>  The id of the target media library

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete media aspect from (overrides CLI configuration)

DESCRIPTION
  Delete an aspect definition

EXAMPLES
  Delete the aspect named "someAspect"

    $ sanity media delete-aspect someAspect
```

## `sanity media deploy-aspect [ASPECTNAME]`

Deploy an aspect

```
USAGE
  $ sanity media deploy-aspect [ASPECTNAME] [-p <id>] [--all] [--media-library-id <value>]

ARGUMENTS
  [ASPECTNAME]  Name of the aspect to deploy

FLAGS
  --all                       Deploy all aspects
  --media-library-id=<value>  The id of the target media library

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to deploy media aspect to (overrides CLI configuration)

DESCRIPTION
  Deploy an aspect

EXAMPLES
  Deploy the aspect named "someAspect"

    $ sanity media deploy-aspect someAspect

  Deploy all aspects

    $ sanity media deploy-aspect --all
```

## `sanity media export [DESTINATION]`

Export file and image assets from a media library (excludes video)

```
USAGE
  $ sanity media export [DESTINATION] [-p <id>] [--asset-concurrency <value>] [--media-library-id <value>]
    [--no-compress] [--overwrite]

ARGUMENTS
  [DESTINATION]  Output destination file path

FLAGS
  --asset-concurrency=<value>  [default: 8] Concurrent number of asset downloads
  --media-library-id=<value>   The id of the target media library
  --no-compress                Skips compressing tarball entries (still generates a gzip file)
  --overwrite                  Overwrite any file with the same name

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to export media from (overrides CLI configuration)

DESCRIPTION
  Export file and image assets from a media library (excludes video)

EXAMPLES
  Export media library interactively

    $ sanity media export

  Export media library to output.tar.gz

    $ sanity media export output.tar.gz

  Export specific media library

    $ sanity media export --media-library-id my-library-id
```

## `sanity media import SOURCE`

Import a set of assets to the target media library.

```
USAGE
  $ sanity media import SOURCE [-p <id>] [--aspect <key=value>...] [--filename <filename>] [--media-library-id
    <value>] [--replace-aspects]

ARGUMENTS
  SOURCE  Directory, archive, or asset URL to import from. An https URL imports one asset that Sanity fetches itself

FLAGS
  --aspect=<key=value>...     Aspect value to set on the imported asset, as key=value. Repeatable. Only applies when the
                              source is a URL - directory and archive imports read aspects from their data.ndjson
  --filename=<filename>       Original filename to store on the asset. Only applies when the source is a URL. Defaults
                              to a name derived from the URL
  --media-library-id=<value>  The id of the target media library
  --replace-aspects           Replace existing aspect data. All versions will be replaced (e.g. published and draft
                              aspect data). Only applies to directory and archive imports

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to import media to (overrides CLI configuration)

DESCRIPTION
  Import a set of assets to the target media library.

EXAMPLES
  Import all assets from the "products" directory

    $ sanity media import products

  Import all assets from "gallery" archive

    $ sanity media import gallery.tar.gz

  Import all assets from the "products" directory and replace aspects

    $ sanity media import products --replace-aspects

  Have Sanity fetch a single asset from a public URL

    $ sanity media import https://example.com/hero.png

  Fetch an asset from a URL and set aspect data on it

    $ sanity media import https://example.com/hero.png --aspect department=Brand
```

## `sanity migrations create [TITLE]`

Create a new migration within your project

```
USAGE
  $ sanity migrations create [TITLE] [-y]

ARGUMENTS
  [TITLE]  Title of migration

FLAGS
  -y, --yes  Use the minimal template without prompts or a document-type filter. Requires a title with an unused
             migration ID.

DESCRIPTION
  Create a new migration within your project

EXAMPLES
  Create a new migration, prompting for title and options

    $ sanity migrations create

  Create a new migration with the provided title, prompting for options

    $ sanity migrations create "Rename field from location to address"

  Create a migration from the minimal template without prompts

    $ sanity migrations create "Add event descriptions" --yes
```

## `sanity migrations list`

List available migrations

```
USAGE
  $ sanity migrations list

DESCRIPTION
  List available migrations

EXAMPLES
  List all available migrations in the project

    $ sanity migrations list
```

## `sanity migrations run [ID]`

Run a migration against a dataset

```
USAGE
  $ sanity migrations run [ID] [--api-version <value>] [--concurrency <value>] [--confirm] [--dataset <value>]
    [--dry-run] [--from-export <value>] [--progress] [-p <id>]

ARGUMENTS
  [ID]  ID

FLAGS
  --api-version=<value>  API version to use when migrating. Defaults to v2024-01-29.
  --concurrency=<value>  [default: 6] How many mutation requests to run in parallel. Must be between 1 and 10. Default:
                         6.
  --[no-]confirm         Prompt for confirmation before running the migration (default: true). Use --no-confirm to skip.
  --dataset=<value>      Dataset to migrate. Defaults to the dataset configured in your Sanity CLI config.
  --[no-]dry-run         By default the migration runs in dry mode. Use --no-dry-run to migrate dataset.
  --from-export=<value>  Use a local dataset export as source for migration instead of calling the Sanity API. Note:
                         this is only supported for dry runs.
  --[no-]progress        Display progress during migration (default: true). Use --no-progress to hide output.

OVERRIDE FLAGS
  -p, --project=<id>  Project ID of the dataset to migrate (overrides CLI configuration)

DESCRIPTION
  Run a migration against a dataset

EXAMPLES
  dry run the migration

    $ sanity migrations run <id>

  execute the migration against a dataset

    $ sanity migrations run <id> --no-dry-run --project xyz --dataset staging

  execute the migration using a dataset export as the source

    $ sanity migrations run <id> --from-export=production.tar.gz --no-dry-run --project xyz --dataset staging
```

## `sanity new [PROJECTNAME]`

Create a Sanity project without an account, and claim it within 72 hours to keep it.

```
USAGE
  $ sanity new [PROJECTNAME] [--json] [--instructions] [--mcp] [--scaffold] [-y]

ARGUMENTS
  [PROJECTNAME]  Display name for the new project

FLAGS
  -y, --yes            Skip prompts and use defaults (project: "My Sanity project")
      --instructions   Print the full setup guide from https://sanity.new and exit, creating nothing
      --[no-]mcp       Add the Sanity MCP server to AI editors found on this machine (on by default; skipped in CI and
                       with --no-scaffold or --json)
      --[no-]scaffold  Set up a Studio in ./sanity and a Next.js website in ./web (on by default)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Create a Sanity project without an account, and claim it within 72 hours to keep it.

  Sets up two folders here: ./sanity, a Studio where you write and edit your
  content, and ./web, a Next.js website that reads it. Both are already
  connected to your new project, so you can start them straight away. Use
  --no-scaffold if you just want the project and nothing else.

  The project is real and works immediately, but it is only yours for 72 hours.
  Claim it with a Sanity account before the deadline and everything you have
  built stays exactly as it is. Claiming is free and takes about a minute. Miss
  the deadline and the project and its content are deleted.

  Two things to keep private: the claim link, because anyone who opens it
  becomes the owner, and the access token saved in ./sanity/.env.local, because
  it can read and change everything in the project. ./web/.env.local has only
  the project ID and dataset. Keep both env files out of git, and never put the
  token in code that runs in the browser.

  Run this command with --instructions for the full agent setup guide.

EXAMPLES
  Create a project with a Studio and a website

    $ sanity new

  Create a project called "My New Project"

    $ sanity new "My New Project"

  Create a project without being asked anything

    $ sanity new --yes

  Create the project only, with no Studio or website

    $ sanity new --no-scaffold

  Create a project and print its details as JSON

    $ sanity new --json

  Print the full setup guide for an AI agent, without creating anything

    $ sanity new --instructions
```

## `sanity openapi get SLUG`

Get an OpenAPI specification by slug

```
USAGE
  $ sanity openapi get SLUG [--format yaml|json] [-w]

ARGUMENTS
  SLUG  Slug of the OpenAPI specification to retrieve

FLAGS
  -w, --web              Open in web browser
      --format=<option>  [default: yaml] Output format: yaml (default), json
                         <options: yaml|json>

DESCRIPTION
  Get an OpenAPI specification by slug

EXAMPLES
  Get a specification (YAML format, default)

    $ sanity openapi get query

  Get specification in JSON format

    $ sanity openapi get query --format=json

  Open specification in browser

    $ sanity openapi get query --web

  Pipe to file

    $ sanity openapi get query > query-api.yaml
```

## `sanity openapi list`

List all available OpenAPI specifications

```
USAGE
  $ sanity openapi list [--json] [-w]

FLAGS
  -w, --web  Open HTTP Reference in web browser

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List all available OpenAPI specifications

EXAMPLES
  List all available OpenAPI specs

    $ sanity openapi list

  List with JSON output

    $ sanity openapi list --json

  Open HTTP Reference in browser

    $ sanity openapi list --web
```

## `sanity organizations create`

Create a new organization

```
USAGE
  $ sanity organizations create [--default-role <value>] [--logo <path>] [--name <value>]

FLAGS
  --default-role=<value>  Default role assigned to new members
  --logo=<path>           Image file to use as the logo: PNG, JPEG, GIF, WebP, SVG, BMP, TIFF, HEIF or AVIF, at most 5
                          MB
  --name=<value>          Organization name

DESCRIPTION
  Create a new organization

EXAMPLES
  Interactively create an organization

    $ sanity organizations create

  Create an organization named "Acme Corp"

    $ sanity organizations create --name "Acme Corp"

  Create an organization with a default member role

    $ sanity organizations create --name "Acme Corp" --default-role member

  Create an organization with a logo

    $ sanity organizations create --name "Acme Corp" --logo ./logo.png
```

## `sanity organizations delete ORGANIZATIONID`

Delete an organization

```
USAGE
  $ sanity organizations delete ORGANIZATIONID [--force]

ARGUMENTS
  ORGANIZATIONID  Organization ID to delete

FLAGS
  --force  Do not prompt for delete confirmation - forcefully delete

DESCRIPTION
  Delete an organization

EXAMPLES
  Delete an organization (prompts for confirmation)

    $ sanity organizations delete org-abc123

  Delete an organization without confirmation

    $ sanity organizations delete org-abc123 --force
```

## `sanity organizations get ORGANIZATIONID`

Get details of an organization

```
USAGE
  $ sanity organizations get ORGANIZATIONID

ARGUMENTS
  ORGANIZATIONID  Organization ID

DESCRIPTION
  Get details of an organization

EXAMPLES
  Get details of a specific organization

    $ sanity organizations get org-abc123
```

## `sanity organizations list`

List organizations you are a member of

```
USAGE
  $ sanity organizations list

DESCRIPTION
  List organizations you are a member of

EXAMPLES
  List all your organizations

    $ sanity organizations list
```

## `sanity organizations update ORGANIZATIONID`

Update an organization

```
USAGE
  $ sanity organizations update ORGANIZATIONID [--default-role <value>] [--logo <path>] [--name <value>] [--slug
  <value>]

ARGUMENTS
  ORGANIZATIONID  Organization ID

FLAGS
  --default-role=<value>  New default role for new members
  --logo=<path>           Image file to use as the logo: PNG, JPEG, GIF, WebP, SVG, BMP, TIFF, HEIF or AVIF, at most 5
                          MB ("" removes it)
  --name=<value>          New organization name
  --slug=<value>          New URL slug (requires authSAML feature on the organization)

DESCRIPTION
  Update an organization

EXAMPLES
  Rename an organization

    $ sanity organizations update org-abc123 --name "New Name"

  Set the organization slug (requires authSAML feature)

    $ sanity organizations update org-abc123 --slug new-slug

  Change the default member role

    $ sanity organizations update org-abc123 --default-role viewer

  Set or replace the organization logo

    $ sanity organizations update org-abc123 --logo ./logo.png

  Remove the organization logo

    $ sanity organizations update org-abc123 --logo ""
```

## `sanity preview [OUTPUTDIR]`

Start a local server to preview a production build

```
USAGE
  $ sanity preview [OUTPUTDIR] [--host <value>] [--port <value>] [--studio <resource-name>]

ARGUMENTS
  [OUTPUTDIR]  Output directory

FLAGS
  --host=<value>            Local network interface to listen on (default: localhost)
  --port=<value>            TCP port to start server on (default: 3333)
  --studio=<resource-name>  Select a Studio by its Blueprint resource name

DESCRIPTION
  Start a local server to preview a production build

EXAMPLES
  $ sanity preview --host=0.0.0.0

  $ sanity preview --port=1942

  $ sanity preview some/build-output-dir
```

## `sanity projects create [PROJECTNAME]`

Create a new Sanity project

```
USAGE
  $ sanity projects create [PROJECTNAME] [--json] [--dataset <value>] [--dataset-visibility private|public] [--logo
    <path>] [--organization <slug|id>] [-y]

ARGUMENTS
  [PROJECTNAME]  Name of the project to create

FLAGS
  -y, --yes                          Skip prompts and use defaults (project: "My Sanity Project", dataset: production,
                                     visibility: public)
      --dataset=<value>              Create a dataset. Prompts for visibility unless specified or --yes used
      --dataset-visibility=<option>  Dataset visibility: public or private
                                     <options: private|public>
      --logo=<path>                  Image file to use as the logo: PNG, JPEG, GIF, WebP, SVG, BMP, TIFF, HEIF or AVIF,
                                     at most 5 MB
      --organization=<slug|id>       Organization to create the project in

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Create a new Sanity project

EXAMPLES
  Interactively create a project

    $ sanity projects create

  Create a project named "My New Project"

    $ sanity projects create "My New Project"

  Create a project in a specific organization

    $ sanity projects create "My Project" --organization=my-org

  Create a project with a private dataset named "staging"

    $ sanity projects create "My Project" --dataset=staging --dataset-visibility=private

  Create a project with a logo

    $ sanity projects create "My Project" --logo ./logo.png

  Create a project non-interactively with JSON output

    $ sanity projects create "CI Project" --yes --json
```

## `sanity projects list`

List your projects

```
USAGE
  $ sanity projects list [--order asc|desc] [--sort id|members|name|url|created]

FLAGS
  --order=<option>  [default: desc] Sort direction
                    <options: asc|desc>
  --sort=<option>   [default: created] Sort field
                    <options: id|members|name|url|created>

DESCRIPTION
  List your projects

EXAMPLES
  List projects

    $ sanity projects list

  List projects sorted by member count, ascending

    $ sanity projects list --sort=members --order=asc
```

## `sanity projects unclaimed`

Recover details for unclaimed projects created on this machine

```
USAGE
  $ sanity projects unclaimed [-p <id>]

FLAGS
  -p, --project=<id>  Project ID to recover

DESCRIPTION
  Recover details for unclaimed projects created on this machine

EXAMPLES
  List locally recorded unclaimed projects

    $ sanity projects unclaimed

  Show recovery details for one project

    $ sanity projects unclaimed --project abc123
```

## `sanity schemas delete`

Delete schema documents by id

```
USAGE
  $ sanity schemas delete --ids <value> [-p <id>] [-d <name>] [--verbose] [-y]

FLAGS
  -d, --dataset=<name>  Delete schemas from a specific dataset
  -y, --yes             Delete schemas without prompting for confirmation. Required in unattended runs.
      --ids=<value>     (required) Comma-separated list of schema ids to delete
      --verbose         Enable verbose logging

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete schema from (overrides CLI configuration)

DESCRIPTION
  Delete schema documents by id

EXAMPLES
  Delete a single schema

    $ sanity schemas delete --ids _.schemas.workspaceName

  Delete multiple schemas

    $ sanity schemas delete --ids _.schemas.workspaceName,_.schemas.otherWorkspace.tag.preview
```

## `sanity schemas deploy`

Deploy schema documents into workspace datasets.

```
USAGE
  $ sanity schemas deploy [--extract-manifest] [--manifest-dir <directory>] [--tag <tag>] [--verbose] [--workspace
    <name>]

FLAGS
  --[no-]extract-manifest     Regenerate manifest before deploying (use --no-extract-manifest to skip)
  --manifest-dir=<directory>  [default: ./dist/static] Directory containing manifest file
  --tag=<tag>                 Add a tag suffix to the schema id
  --verbose                   Print detailed information during deployment
  --workspace=<name>          The name of the workspace to deploy a schema for

DESCRIPTION
  Deploy schema documents into workspace datasets.

  Note: This command is experimental and subject to change.

  Regenerates a manifest file by default. To re-use an existing manifest, use --no-extract-manifest.

EXAMPLES
  Deploy all workspace schemas

    $ sanity schemas deploy

  Deploy the schema for only the workspace "default"

    $ sanity schemas deploy --workspace default
```

## `sanity schemas extract`

Extract a JSON representation of a Sanity schema within a Studio context.

```
USAGE
  $ sanity schemas extract [--config-path <path>] [--enforce-required-fields] [--force] [--format <format>] [--path
    <value>] [--watch] [--watch-patterns <glob>...] [--workspace <name>]

FLAGS
  --config-path=<path>        Path to the Sanity Studio config file
  --enforce-required-fields   Makes the schema generated treat fields marked as required as non-optional
  --force                     Overwrite an existing schema file
  --format=<format>           [default: groq-type-nodes] Output format (currently only groq-type-nodes)
  --path=<value>              Optional path to specify destination of the schema file
  --watch                     Enable watch mode to re-extract schema on file changes
  --watch-patterns=<glob>...  Additional glob pattern(s) to watch (can be specified multiple times)
  --workspace=<name>          The name of the workspace to generate a schema for

DESCRIPTION
  Extract a JSON representation of a Sanity schema within a Studio context.

  Note: This command is experimental and subject to change.

EXAMPLES
  Extracts schema types in a Sanity project with more than one workspace

    $ sanity schemas extract --workspace default

  Watch mode - re-extract on changes

    $ sanity schemas extract --watch

  Watch with custom glob patterns

    $ sanity schemas extract --watch --watch-patterns "lib/**/*.ts"
```

## `sanity schemas list`

List stored schemas in the Studio workspaces or in the dataset selected in Blueprints mode.

```
USAGE
  $ sanity schemas list [--json] [--id <schema_id>]

FLAGS
  --id=<schema_id>  Fetch a single schema by id

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List stored schemas in the Studio workspaces or in the dataset selected in Blueprints mode.

  Note: This command is experimental and subject to change.

EXAMPLES
  List all schemas found in any workspace dataset in a table

    $ sanity schemas list

  Get a schema for a given id

    $ sanity schemas list --id _.schemas.workspaceName

  Get stored schemas as pretty-printed json-array

    $ sanity schemas list --json

  Get singular stored schema as pretty-printed json-object

    $ sanity schemas list --json --id _.schemas.workspaceName
```

## `sanity schemas validate`

Validates all schema types specified in a workspace

```
USAGE
  $ sanity schemas validate [--debug-metafile-path <value>] [--format pretty|ndjson|json] [--level error|warning]
    [--workspace <value>]

FLAGS
  --format=<option>    [default: pretty] The output format used to print schema errors and warnings
                       <options: pretty|ndjson|json>
  --level=<option>     [default: warning] The minimum level reported out
                       <options: error|warning>
  --workspace=<value>  The name of the workspace to use when validating all schema types

DEBUG FLAGS
  --debug-metafile-path=<value>  Optional path where a metafile will be written for build analysis. Only written on
                                 successful validation. Can be analyzed at https://esbuild.github.io/analyze/

DESCRIPTION
  Validates all schema types specified in a workspace

EXAMPLES
  Validates all schema types in a Sanity project with more than one workspace

    $ sanity schemas validate --workspace default

  Save the results of the report into a file

    $ sanity schemas validate > report.txt

  Report out only errors

    $ sanity schemas validate --level error

  Generate a report which can be analyzed with https://esbuild.github.io/analyze/

    $ sanity schemas validate --debug-metafile-path metafile.json
```

## `sanity skills install`

Install Sanity agent skills for detected AI editors (Antigravity, Claude Code, Cline, Codex CLI, Cursor, Gemini CLI, GitHub Copilot CLI, OpenCode, Pi, VS Code, VS Code Insiders)

```
USAGE
  $ sanity skills install

DESCRIPTION
  Install Sanity agent skills for detected AI editors (Antigravity, Claude Code, Cline, Codex CLI, Cursor, Gemini CLI,
  GitHub Copilot CLI, OpenCode, Pi, VS Code, VS Code Insiders)

EXAMPLES
  Install Sanity agent skills for detected AI editors

    $ sanity skills install
```

## `sanity telemetry disable`

Disable telemetry for your account

```
USAGE
  $ sanity telemetry disable

DESCRIPTION
  Disable telemetry for your account

EXAMPLES
  Disable telemetry for your account

    $ sanity telemetry telemetry disable
```

## `sanity telemetry enable`

Enable telemetry for your account

```
USAGE
  $ sanity telemetry enable

DESCRIPTION
  Enable telemetry for your account

EXAMPLES
  Enable telemetry for your account

    $ sanity telemetry telemetry enable
```

## `sanity telemetry status`

Check telemetry status for your account

```
USAGE
  $ sanity telemetry status

DESCRIPTION
  Check telemetry status for your account

EXAMPLES
  Check telemetry status for your account

    $ sanity telemetry telemetry status
```

## `sanity tokens create [LABEL]`

Create a new API token with access to an organization and its projects

```
USAGE
  $ sanity tokens create [LABEL] [--json] [-p <id>] [--organization <id>] [--description <text>] [--expires-at
    2027-01-01] [--grant context=editor...] [--role viewer-published] [-y]

ARGUMENTS
  [LABEL]  Label for the new token

FLAGS
  -y, --yes                      Skip prompts and use defaults (unattended mode)
      --description=<text>       Description of what the token is for (max 500 characters)
      --expires-at=2027-01-01    Date or timestamp the token expires (ISO 8601; tokens never expire by default)
      --grant=context=editor...  Access to grant, as <permission>[=<role>] or project:<projectId>=<role>[,<role>].
                                 Permissions: context, blueprints, media-library, canvas, sdk-apps, access,
                                 deploy-studios. Repeatable
      --role=viewer-published    Role to assign on the project. viewer-published reads only published documents, for
                                 production sites and apps. viewer also reads drafts and release versions, for previews
                                 and Visual Editing. Without --role, unattended mode uses viewer and warns

OVERRIDE FLAGS
  -p, --project=<id>       Project ID to create token in (overrides CLI configuration)
      --organization=<id>  Organization to create an organization token in (overrides CLI configuration)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Create a new API token with access to an organization and its projects

EXAMPLES
  Create a token, choosing its access interactively

    $ sanity tokens create "My API Token"

  Create an organization token with Context, Blueprints and project access

    $ sanity tokens create "CI Token" --grant context=developer --grant blueprints --grant project:abc123=editor

  Create a project token with editor role

    $ sanity tokens create "My Token" --project abc123 --role=editor

  Create a project token in unattended mode

    $ sanity tokens create "CI Token" --role=editor --yes

  Create a project token for a production site that reads only published documents

    $ sanity tokens create "Frontend Token" --role=viewer-published --yes

  Create a token that expires on a given date

    $ sanity tokens create "Build Token" --expires-at 2027-01-01

  Output token information as JSON

    $ sanity tokens create "API Token" --json
```

## `sanity tokens delete [TOKENID]`

Delete an API token from a project or organization

```
USAGE
  $ sanity tokens delete [TOKENID] [--organization <id> | -p <id>] [-y]

ARGUMENTS
  [TOKENID]  Token ID to delete (will prompt if not provided)

FLAGS
  -y, --yes                Skip confirmation prompt (unattended mode)
      --organization=<id>  Delete a token managed by this organization

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to delete token from (overrides CLI configuration)

DESCRIPTION
  Delete an API token from a project or organization

EXAMPLES
  Interactively select and delete an organization token

    $ sanity tokens delete --organization org123

  Delete an organization token without confirmation

    $ sanity tokens delete silJ2lFmK6dONB --organization org123 --yes

  Interactively select and delete a token

    $ sanity tokens delete

  Delete a specific token by ID

    $ sanity tokens delete silJ2lFmK6dONB

  Delete a specific token without confirmation prompt

    $ sanity tokens delete silJ2lFmK6dONB --yes

  Delete a token from a specific project

    $ sanity tokens delete --project abc123
```

## `sanity tokens list`

List API tokens for a project or organization

```
USAGE
  $ sanity tokens list [--json] [--organization <id> | -p <id>]

FLAGS
  --organization=<id>  List tokens managed by this organization

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list tokens for (overrides CLI configuration)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  List API tokens for a project or organization

EXAMPLES
  List tokens managed by an organization

    $ sanity tokens list --organization org123

  List tokens for the project

    $ sanity tokens list

  List tokens in JSON format

    $ sanity tokens list --json

  List tokens for a specific project

    $ sanity tokens list --project abc123
```

## `sanity tokens rotate`

Rotate an API token, replacing its secret with a new one

```
USAGE
  $ sanity tokens rotate [--json] [-t <token>]

FLAGS
  -t, --token=<token>  Token to rotate (prefer standard input to keep it out of shell history)

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Rotate an API token, replacing its secret with a new one

EXAMPLES
  Rotate the token piped on standard input

    echo "$SANITY_TOKEN" | sanity tokens rotate

  Rotate a token read from a file

    $ sanity tokens rotate < token.txt

  Output the rotated token as JSON

    echo "$SANITY_TOKEN" | sanity tokens rotate --json
```

## `sanity typegen generate`

Sanity TypeGen

```
USAGE
  $ sanity typegen generate [--config-path <value>] [--watch]

FLAGS
  --config-path=<value>  [Default: sanity-typegen.json] Specifies the path to the typegen configuration file. This file
                         should be a JSON file that contains settings for the type generation process.
  --watch                [Default: false] Run the typegen in watch mode

DESCRIPTION
  Sanity TypeGen

  Configuration:
  This command can utilize configuration settings defined in a `sanity-typegen.json` file. These settings include:

  - "path": Specifies a glob pattern to locate your TypeScript or JavaScript files.
  Default: "./src/**/*.{ts,tsx,js,jsx}"

  - "schema": Defines the path to your Sanity schema file. This file should be generated using the `sanity schema
  extract` command.
  Default: "schema.json"

  - "generates": Indicates the path where the generated TypeScript type definitions will be saved.
  Default: "./sanity.types.ts"

  The default configuration values listed above are used if not overridden in your `sanity-typegen.json` configuration
  file. To customize the behavior of the type generation, adjust these properties in the configuration file according to
  your project's needs.

  Note:
  - The `sanity schema extract` command is a prerequisite for extracting your Sanity Studio schema into a `schema.json`
  file, which is then used by the `sanity typegen generate` command to generate type definitions.
  - To generate types for several datasets, list them in `typegen.resources` in `sanity.cli.ts` (beta). Each resource
  uses its own `schema` file, or the schema bound to its dataset when `schema` is omitted. With `--watch`, a schema
  bound to a dataset is fetched once, when the watcher starts. Restart it after deploying a schema.

EXAMPLES
  Generate TypeScript type definitions from a Sanity Studio schema extracted using the `sanity schema extract`
  command.

    $ sanity typegen generate
```

## `sanity undeploy [APPID]`

Removes the deployed Sanity Studio/App from Sanity hosting

```
USAGE
  $ sanity undeploy [APPID] [-j] [--dry-run] [-y]

ARGUMENTS
  [APPID]  ID of the application to undeploy. Overrides `deployment.appId` in sanity.cli.ts

FLAGS
  -j, --json     Output the result as JSON
  -y, --yes      Unattended mode, answers "yes" to any "yes/no" prompt and otherwise uses defaults
      --dry-run  Report what would be undeployed without deleting anything

DESCRIPTION
  Removes the deployed Sanity Studio/App from Sanity hosting

EXAMPLES
  Undeploy the studio or application after confirming

    $ sanity undeploy

  Undeploy the studio or application with the given ID

    $ sanity undeploy abc123

  Report what would be undeployed without deleting anything

    $ sanity undeploy --dry-run

  Undeploy without prompting and report the result as JSON

    $ sanity undeploy --json --yes
```

## `sanity users invite [EMAIL]`

Invite a new user to the project

```
USAGE
  $ sanity users invite [EMAIL] [-p <id>] [--role <value>]

ARGUMENTS
  [EMAIL]  Email address to invite

FLAGS
  --role=<value>  Role to invite the user as

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to invite user to (overrides CLI configuration)

DESCRIPTION
  Invite a new user to the project

EXAMPLES
  Invite a new user to the project (prompt for details)

    $ sanity users invite

  Send a new user invite to the email "pippi@sanity.io", prompt for role

    $ sanity users invite pippi@sanity.io

  Send a new user invite to the email "pippi@sanity.io", as administrator

    $ sanity users invite pippi@sanity.io --role administrator

  Invite a user to a specific project

    $ sanity users invite pippi@sanity.io --project abc123
```

## `sanity users list`

List project members

```
USAGE
  $ sanity users list [-p <id>] [--invitations] [--order asc|desc] [--robots] [--sort id|name|role|date]

FLAGS
  --[no-]invitations  Includes or excludes pending invitations
  --order=<option>    [default: asc] Sort output ascending/descending
                      <options: asc|desc>
  --[no-]robots       Includes or excludes robots (token users)
  --sort=<option>     [default: date] Sort users by specified column
                      <options: id|name|role|date>

OVERRIDE FLAGS
  -p, --project=<id>  Project ID to list users for (overrides CLI configuration)

DESCRIPTION
  List project members

EXAMPLES
  List all users of the project

    $ sanity users list

  List all users of the project, but exclude pending invitations and robots

    $ sanity users list --no-invitations --no-robots

  List all users, sorted by role

    $ sanity users list --sort role

  List users for a specific project

    $ sanity users list --project abc123
```

## `sanity versions`

Show installed package versions

```
USAGE
  $ sanity versions

DESCRIPTION
  Show installed package versions

EXAMPLES
  $ sanity versions
```

## `sanity whoami`

Show the user or API token the CLI is authenticated as

```
USAGE
  $ sanity whoami [--json]

GLOBAL FLAGS
  --json  Format output as json.

DESCRIPTION
  Show the user or API token the CLI is authenticated as

EXAMPLES
  Show the currently authenticated user

    $ sanity whoami

  Output the current user as JSON, for scripts and agents

    $ sanity whoami --json
```

## `sanity workflows abort INSTANCEID`

Abort an in-flight workflow instance — a hard stop: pending effects are cancelled, stage guards removed, and the instance is marked terminal where it stands.

```
USAGE
  $ sanity workflows abort INSTANCEID [--path <file|dir>] [--deployment <value> | --partition <value>] [--reason
    <value>]

ARGUMENTS
  INSTANCEID  Workflow instance id.

FLAGS
  --deployment=<value>  Deployment name — narrow the instance search to the resource that deployment targets; the
                        partition still comes from the loaded instance.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                        instance; the instance's stored partition is what the command uses.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --reason=<value>      Reason for aborting (recorded in history).

DESCRIPTION
  Abort an in-flight workflow instance — a hard stop: pending effects are cancelled, stage guards removed, and the
  instance is marked terminal where it stands.

EXAMPLES
  $ sanity workflows abort wf-instance.abc123

  $ sanity workflows abort wf-instance.abc123 --reason 'superseded by relaunch'
```

## `sanity workflows blueprints generate`

Generate the Sanity Blueprints runtime the definitions require, next to sanity.workflow.ts. Writes the workflow resources, one function per derived need, the effect-handler registry, and a handler stub per declared effect. Covers every deployment in the config, because the emitted resources module declares them all. Document functions deploy from sanity.blueprint.ts to a project stack with a project token; a generated heartbeat deploys from workflows-heartbeat/ to an organization stack with an organization deploy token.

```
USAGE
  $ sanity workflows blueprints generate [--path <file|dir>] [--verbose | --check]

FLAGS
  --check            Verify the tree on disk still matches the definitions; write nothing and exit non-zero on any
                     difference. The CI drift gate.
  --path=<file|dir>  Path to a sanity.workflow file, or a directory to search from upward through its parents. Defaults
                     to the current directory.
  --verbose          Print the full runtime-needs report, every file written, and the heartbeat stack instructions even
                     when its files are unchanged, in place of the summary of what changed and what needs you.

DESCRIPTION
  Generate the Sanity Blueprints runtime the definitions require, next to sanity.workflow.ts. Writes the workflow
  resources, one function per derived need, the effect-handler registry, and a handler stub per declared effect. Covers
  every deployment in the config, because the emitted resources module declares them all. Document functions deploy from
  sanity.blueprint.ts to a project stack with a project token; a generated heartbeat deploys from workflows-heartbeat/
  to an organization stack with an organization deploy token.

EXAMPLES
  $ sanity workflows blueprints generate

  $ sanity workflows blueprints generate --verbose

  $ sanity workflows blueprints generate --check
```

## `sanity workflows codemod packages [PATH]`

Move imports and package.json dependencies from the retired Workflows packages to @sanity/workflows, @sanity/workflows-ui, @sanity/workflows-cli, and @sanity/workflows-test. Rewrites module specifiers in import, export, dynamic import(), require(), and vi.mock() calls, and replaces the old packages in every package.json dependency field. Imports of exports renamed in the same release, such as workflowStudioPlugin, are renamed with every reference to them, as are names after an import() type. A name read through export *, require(), import x = require(), a dynamic import(), a mocked module factory, a computed member, or destructuring from a namespace keeps its old name, so check require() calls, plain JavaScript files, and test mocks by hand. Package names in other strings, comments, and built-up specifiers are listed for you to fix by hand, as are members read through a namespace name the file declares again: rename one if it reads the import. Generated blueprint files are skipped: run blueprints generate after installing. Lockfiles are never edited.

```
USAGE
  $ sanity workflows codemod packages [PATH...] [--dry-run]

ARGUMENTS
  [PATH...]  File or directory to rewrite. Pass several to limit the run; defaults to the current directory. Directories
             skip node_modules, dist, and files git ignores.

FLAGS
  --dry-run  Print what would change and write nothing.

DESCRIPTION
  Move imports and package.json dependencies from the retired Workflows packages to @sanity/workflows,
  @sanity/workflows-ui, @sanity/workflows-cli, and @sanity/workflows-test. Rewrites module specifiers in import, export,
  dynamic import(), require(), and vi.mock() calls, and replaces the old packages in every package.json dependency
  field. Imports of exports renamed in the same release, such as workflowStudioPlugin, are renamed with every reference
  to them, as are names after an import() type. A name read through export *, require(), import x = require(), a dynamic
  import(), a mocked module factory, a computed member, or destructuring from a namespace keeps its old name, so check
  require() calls, plain JavaScript files, and test mocks by hand. Package names in other strings, comments, and
  built-up specifiers are listed for you to fix by hand, as are members read through a namespace name the file declares
  again: rename one if it reads the import. Generated blueprint files are skipped: run blueprints generate after
  installing. Lockfiles are never edited.

EXAMPLES
  $ sanity workflows codemod packages --dry-run

  $ sanity workflows codemod packages

  $ sanity workflows codemod packages apps/studio packages/shared
```

## `sanity workflows definitions delete NAME`

Delete a deployed workflow definition (every version, or one via --version). Refuses while non-terminal instances exist unless --cascade aborts them first — instances are aborted in place, never deleted.

```
USAGE
  $ sanity workflows definitions delete NAME [--path <file|dir>] [--deployment <value> | --partition <value>] [--version <value>]
    [--cascade] [--reason <value>]

ARGUMENTS
  NAME  Workflow definition name.

FLAGS
  --cascade             Abort every non-terminal instance pinned to the targeted versions, then delete.
  --deployment=<value>  Deployment name — the unique identity of one deployment in the config.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — selects the deployment to act on while the
                        partition names exactly one; pass --deployment when it spans several.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --reason=<value>      Free-text reason — recorded on each cascade-abort history entry.
  --version=<value>     Delete only this deployed version (default: every version).

DESCRIPTION
  Delete a deployed workflow definition (every version, or one via --version). Refuses while non-terminal instances
  exist unless --cascade aborts them first — instances are aborted in place, never deleted.

EXAMPLES
  $ sanity workflows definitions delete my-workflow

  $ sanity workflows definitions delete my-workflow --version 2

  $ sanity workflows definitions delete my-workflow --cascade --reason 'workflow retired'
```

## `sanity workflows definitions diff NAME`

Diff an in-code definition against the deployed version (latest by default).

```
USAGE
  $ sanity workflows definitions diff NAME [--path <file|dir>] [--deployment <value> | --partition <value>] [--version
  <value>]

ARGUMENTS
  NAME  Workflow definition name.

FLAGS
  --deployment=<value>  Deployment name — the unique identity of one deployment in the config.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — selects the deployment to act on while the
                        partition names exactly one; pass --deployment when it spans several.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --version=<value>     Deployed version to diff against (default: latest).

DESCRIPTION
  Diff an in-code definition against the deployed version (latest by default).

EXAMPLES
  $ sanity workflows definitions diff product-launch

  $ sanity workflows definitions diff product-launch --version 2
```

## `sanity workflows definitions list`

List deployed workflow definitions.

```
USAGE
  $ sanity workflows definitions list [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--limit <value>] [--name <value>] [--json]

FLAGS
  --deployment=<value>  Deployment name — read only the resource and partition that deployment targets.
  --json                Emit structured JSON instead of rendered output.
  --limit=<value>       [default: 100] The maximum number of definitions to return.
  --name=<value>        Filter to a single workflow definition name (e.g. product-launch).
  --partition=<value>   Workflow environment partition (e.g. prod, test) — an optional query filter that also narrows
                        which resources are searched; omit to span them all.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  List deployed workflow definitions.

EXAMPLES
  $ sanity workflows definitions list

  $ sanity workflows definitions list --partition prod

  $ sanity workflows definitions list --json
```

## `sanity workflows definitions show NAME`

Show a deployed workflow definition.

```
USAGE
  $ sanity workflows definitions show NAME [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--version <value>] [--json]

ARGUMENTS
  NAME  Workflow definition name.

FLAGS
  --deployment=<value>  Deployment name — read only the resource and partition that deployment targets.
  --json                Emit structured JSON instead of rendered output.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — an optional query filter that also narrows
                        which resources are searched; omit to span them all.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --version=<value>     Specific version (default: latest).

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  Show a deployed workflow definition.
```

## `sanity workflows definitions validate FILE`

Validate workflow definitions in JSON files without a config, login, or network access. Checks shape, cross-field rules, and GROQ syntax; deploy additionally checks duplicate names, spawn dependencies, resource bindings, project roles, and the reader-model acknowledgement. Exits non-zero when any definition is invalid. A file that cannot be read, is not valid JSON, or does not hold definition objects stops the command with an error message instead of a report, including with --json.

```
USAGE
  $ sanity workflows definitions validate FILE... [--json]

ARGUMENTS
  FILE...  JSON file holding one definition or an array of them. Pass several files to validate a parent and its child
           workflows together.

FLAGS
  --json  Emit structured JSON instead of rendered output.

DESCRIPTION
  Validate workflow definitions in JSON files without a config, login, or network access. Checks shape, cross-field
  rules, and GROQ syntax; deploy additionally checks duplicate names, spawn dependencies, resource bindings, project
  roles, and the reader-model acknowledgement. Exits non-zero when any definition is invalid. A file that cannot be
  read, is not valid JSON, or does not hold definition objects stops the command with an error message instead of a
  report, including with --json.

EXAMPLES
  $ sanity workflows definitions validate review.json

  $ sanity workflows definitions validate parent.json child.json

  $ sanity workflows definitions validate review.json --json
```

## `sanity workflows deploy`

Validate workflow definitions, check any generated runtime beside the config against them, then diff and deploy to the resource bound by the selected deployment. A generated runtime that no longer matches the definitions fails the deploy before anything is written; regenerate it with `sanity-workflows blueprints generate`.

```
USAGE
  $ sanity workflows deploy [--path <file|dir>] [--all-partitions |  | [--deployment <value> | --partition <value>]]
    [--dry-run] [--check] [--verbose] [--only <value>] [--share-defs]

FLAGS
  --all-partitions      Deploy every deployment in the config, not just a selection.
  --check               Validate definitions and check any generated runtime against them; do not contact the dataset.
  --deployment=<value>  Deployment name — the unique identity of one deployment in the config.
  --dry-run             Validate definitions, check any generated runtime against them, and diff against the deployed
                        version; do not write.
  --only=<value>        Limit deploy/check/diff to a single workflow definition by name (deployments are selected with
                        --deployment). Every targeted deployment must contain it. The generated-runtime check still
                        covers the whole config, because the generated tree declares every deployment in it.
  --partition=<value>   Workflow partition (e.g. prod, test) — deploys every deployment using that partition across
                        configured resources.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --[no-]share-defs     Share the definition documents newly created by this deploy with Sanity — the full document,
                        verbatim (structure, names, filters, effect configuration, seeded values), plus its deployment
                        coordinates (project and dataset, or resource id); never content documents, instances, or your
                        Sanity auth token. Sharing is the default in every environment, including CI / non-TTY /
                        DO_NOT_TRACK. Use --no-share-defs to opt out.
  --verbose             When no generated runtime is here, print the full report of the Sanity Functions the selected
                        deployments need, in place of the summary.

DESCRIPTION
  Validate workflow definitions, check any generated runtime beside the config against them, then diff and deploy to the
  resource bound by the selected deployment. A generated runtime that no longer matches the definitions fails the deploy
  before anything is written; regenerate it with `sanity-workflows blueprints generate`.

EXAMPLES
  $ sanity workflows deploy --deployment review-prod

  $ sanity workflows deploy --partition prod

  $ sanity workflows deploy --all-partitions

  $ sanity workflows deploy --check

  $ sanity workflows deploy --dry-run

  $ sanity workflows deploy --check --verbose

  $ sanity workflows deploy --only product-launch
```

## `sanity workflows diagnose INSTANCEID`

Explain why a workflow instance is or isn't progressing, and what would unstick it.

```
USAGE
  $ sanity workflows diagnose INSTANCEID [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--json]

ARGUMENTS
  INSTANCEID  Workflow instance id.

FLAGS
  --deployment=<value>  Deployment name — narrow the instance search to the resource that deployment targets; the
                        partition still comes from the loaded instance.
  --json                Emit structured JSON instead of rendered output.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                        instance; the instance's stored partition is what the command uses.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  Explain why a workflow instance is or isn't progressing, and what would unstick it.

EXAMPLES
  $ sanity workflows diagnose wf-instance.abc123

  $ sanity workflows diagnose wf-instance.abc123 --partition prod

  $ sanity workflows diagnose wf-instance.abc123 --json
```

## `sanity workflows fire-action INSTANCEID`

Fire an action on an instance to unstick a waiting activity — the write acts as the configured token. Omit --action to list what can be fired.

```
USAGE
  $ sanity workflows fire-action INSTANCEID [--path <file|dir>] [--deployment <value> | --partition <value>] [--activity
    <value>] [--action <value>] [--param <value>...] [--json]

ARGUMENTS
  INSTANCEID  Workflow instance id.

FLAGS
  --action=<value>      Action to fire. Omit to list the actions available on the instance.
  --activity=<value>    Activity the action belongs to. Required to fire; omit --action to list.
  --deployment=<value>  Deployment name — narrow the instance search to the resource that deployment targets; the
                        partition still comes from the loaded instance.
  --json                Emit structured JSON instead of rendered output.
  --param=<value>...    [default: ] Action param as key=value (repeatable). Values are JSON-parsed, falling back to a
                        string.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                        instance; the instance's stored partition is what the command uses.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

DESCRIPTION
  Fire an action on an instance to unstick a waiting activity — the write acts as the configured token. Omit --action to
  list what can be fired.

EXAMPLES
  $ sanity workflows fire-action wf-instance.abc123

  $ sanity workflows fire-action wf-instance.abc123 --activity approve --action approve

  $ sanity workflows fire-action wf-instance.abc123 --activity publish --action publish --param note=shipping
```

## `sanity workflows list`

List workflow instances (in-flight by default) across the resources sanity.workflow.ts declares, or in the one resource --workflow-resource (or --project-id with --dataset) names.

```
USAGE
  $ sanity workflows list [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--include-completed] [--failed] [--definition <value>] [--document
    <value>] [--assignment-user <value>] [--assignment-role <value>...] [--assignment-state unrouted|routed|held...]
    [--limit <value>] [--json]

FLAGS
  --assignment-role=<value>...    A literal project role held by --assignment-user. Repeat for multiple roles.
  --assignment-state=<option>...  Assignment state to include: unrouted, routed (offered through a supplied role), or
                                  held. Repeat for multiple states.
                                  <options: unrouted|routed|held>
  --assignment-user=<value>       Account-global user id used for viewer-scoped assignment filtering and counts.
  --definition=<value>            Only instances of this workflow definition (its `name`; the instance's `definition`
                                  field).
  --deployment=<value>            Deployment name — read only the resource and partition that deployment targets.
  --document=<value>              Only instances that reference this document (resource-qualified GDR URI, e.g.
                                  "dataset:proj:ds:article-1").
  --failed                        Only instances with at least one failed activity.
  --include-completed             Include completed/aborted instances (default: in-flight only).
  --json                          Emit structured JSON instead of rendered output.
  --limit=<value>                 [default: 50] Maximum rows to return.
  --partition=<value>             Workflow environment partition (e.g. prod, test) — an optional query filter that also
                                  narrows which resources are searched; omit to span them all.
  --path=<file|dir>               Path to a sanity.workflow file, or a directory to search from upward through its
                                  parents. Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  List workflow instances (in-flight by default) across the resources sanity.workflow.ts declares, or in the one
  resource --workflow-resource (or --project-id with --dataset) names.

EXAMPLES
  $ sanity workflows list

  $ sanity workflows list --include-completed

  $ sanity workflows list --workflow-resource media-library:mlAbc123

  $ sanity workflows list --definition product-launch

  $ sanity workflows list --document dataset:proj:ds:article-1

  $ sanity workflows list --assignment-user gAda --assignment-role legal --assignment-state routed

  $ sanity workflows list --partition prod

  $ sanity workflows list --json
```

## `sanity workflows nuke`

Delete engine-owned documents — a whole deployment partition, or a single instance.

```
USAGE
  $ sanity workflows nuke [--path <file|dir>] [--deployment <value>] [--partition <value>] [--instance <value>]
    [--force]

FLAGS
  --deployment=<value>  The deployment name to reset. With --instance, narrows which deployment the instance is looked
                        up in when its partition spans several.
  --force               Skip the confirmation prompt (for scripts/CI). The plan still prints.
  --instance=<value>    Delete a single terminal instance by id, plus its guard docs, instead of a partition.
  --partition=<value>   The deployment partition to reset (while it names exactly one deployment). Not valid with
                        --instance, which reads its partition from the stored instance.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

DESCRIPTION
  Delete engine-owned documents — a whole deployment partition, or a single instance.

  The reset for a dataset holding engine documents the versioned upgrade framework cannot yet migrate: deletes the
  partition's instances, definitions, and guards (across every alias-bound resource). --instance <id> instead deletes
  one terminal instance plus its guards. Content documents are never touched. Prints a dry-run plan, then confirms
  (--force skips the prompt; the plan still prints).

EXAMPLES
  $ sanity workflows nuke --deployment plugin-dev

  $ sanity workflows nuke --partition plugin-dev --force

  $ sanity workflows nuke --instance plugin-dev.wf-instance.abc123
```

## `sanity workflows reset-activity INSTANCEID ACTIVITY`

Reset a failed activity on an in-flight instance — back to active to re-run it, or --skip to bypass it (mark it skipped) so a gated exit transition can fire.

```
USAGE
  $ sanity workflows reset-activity INSTANCEID ACTIVITY [--path <file|dir>] [--deployment <value> | --partition <value>]
    [--skip]

ARGUMENTS
  INSTANCEID  Workflow instance id.
  ACTIVITY    Activity name within the current stage.

FLAGS
  --deployment=<value>  Deployment name — narrow the instance search to the resource that deployment targets; the
                        partition still comes from the loaded instance.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                        instance; the instance's stored partition is what the command uses.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.
  --skip                Bypass the activity (mark it skipped) instead of re-running it (back to active).

DESCRIPTION
  Reset a failed activity on an in-flight instance — back to active to re-run it, or --skip to bypass it (mark it
  skipped) so a gated exit transition can fire.

EXAMPLES
  $ sanity workflows reset-activity wf-instance.abc123 legal-review

  $ sanity workflows reset-activity wf-instance.abc123 legal-review --skip
```

## `sanity workflows show INSTANCEID`

Show the state, activities, and effects of a workflow instance.

```
USAGE
  $ sanity workflows show INSTANCEID [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--include history...] [--json]

ARGUMENTS
  INSTANCEID  Workflow instance document id.

FLAGS
  --deployment=<value>   Deployment name — narrow the instance search to the resource that deployment targets; the
                         partition still comes from the loaded instance.
  --include=<option>...  [default: ] Optional sections to include in rendered output (--json always carries the full
                         document).
                         <options: history>
  --json                 Emit structured JSON instead of rendered output.
  --partition=<value>    Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                         instance; the instance's stored partition is what the command uses.
  --path=<file|dir>      Path to a sanity.workflow file, or a directory to search from upward through its parents.
                         Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  Show the state, activities, and effects of a workflow instance.

EXAMPLES
  $ sanity workflows show wf-instance.abc123

  $ sanity workflows show wf-instance.abc123 --include history

  $ sanity workflows show wf-instance.abc123 --json
```

## `sanity workflows start NAME`

Start a workflow instance from a deployed definition. Supply values for the workflow's input-sourced fields with --field (e.g. the subject document ref).

```
USAGE
  $ sanity workflows start NAME [--path <file|dir>] [--deployment <value> | --partition <value>] [--version <value>]
    [--field <value>...] [--release-resource <alias>] [--instance-id <value>] [--json]

ARGUMENTS
  NAME  Workflow definition name.

FLAGS
  --deployment=<value>        Deployment name — the unique identity of one deployment in the config.
  --field=<value>...          [default: ] Initial value for a declared input-sourced field, as name=value (repeatable).
                              Values are JSON-parsed, falling back to a string; ref kinds take a JSON object with a GDR
                              `id` and doc `type`. A release ref also takes a bare Content Release name.
  --instance-id=<value>       Start under this instance id — for retries. The id is the start's idempotency key: pass
                              the id of a start that failed partway and the engine resumes it instead of creating a
                              duplicate (an already-settled start replays as a no-op). Omit to mint a fresh id.
  --json                      Emit structured JSON instead of rendered output.
  --partition=<value>         Workflow environment partition (e.g. prod, test) — selects the deployment to act on while
                              the partition names exactly one; pass --deployment when it spans several.
  --path=<file|dir>           Path to a sanity.workflow file, or a directory to search from upward through its parents.
                              Defaults to the current directory.
  --release-resource=<alias>  Resource alias (from the deployment's `resourceAliases`) that bare release names in
                              --field point at. Needed when the deployment binds several other resources.
  --version=<value>           Definition version to start from (default: highest deployed).

DESCRIPTION
  Start a workflow instance from a deployed definition. Supply values for the workflow's input-sourced fields with
  --field (e.g. the subject document ref).

EXAMPLES
  $ sanity workflows start product-launch

  $ sanity workflows start article-review --field subject='{"id":"dataset:proj:ds:article-1","type":"article"}'

  $ sanity workflows start release-review --field release=rA1b2C3d4

  $ sanity workflows start release-review --field release=rA1b2C3d4 --release-resource content

  $ sanity workflows start product-launch --version 2 --partition prod

  $ sanity workflows start product-launch --instance-id prod.wf-instance.a1b2c3d4e5f6
```

## `sanity workflows tail INSTANCEID`

Stream new history entries on a workflow instance as they land in its workflow resource.

```
USAGE
  $ sanity workflows tail INSTANCEID [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]]

ARGUMENTS
  INSTANCEID  Workflow instance id to tail.

FLAGS
  --deployment=<value>  Deployment name — narrow the instance search to the resource that deployment targets; the
                        partition still comes from the loaded instance.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — narrows which resources are searched for the
                        instance; the instance's stored partition is what the command uses.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  Stream new history entries on a workflow instance as they land in its workflow resource.

EXAMPLES
  $ sanity workflows tail wf-instance.abc123
```

## `sanity workflows whoami`

Show the user ID Workflows records for your login. Put the Sanity user ID in user assignee fields.

```
USAGE
  $ sanity workflows whoami [--workflow-resource <type>:<id> | -p <id> | -d <name> |  | --path <file|dir> |
    [--deployment <value> | --partition <value>]] [--json]

FLAGS
  --deployment=<value>  Deployment name — read only the resource and partition that deployment targets.
  --json                Emit structured JSON instead of rendered output.
  --partition=<value>   Workflow environment partition (e.g. prod, test) — an optional query filter that also narrows
                        which resources are searched; omit to span them all.
  --path=<file|dir>     Path to a sanity.workflow file, or a directory to search from upward through its parents.
                        Defaults to the current directory.

OVERRIDE FLAGS
  -d, --dataset=<name>                 Dataset to read, with --project-id (overrides sanity.workflow.ts)
  -p, --project-id=<id>                Project ID of the dataset to read, with --dataset (overrides sanity.workflow.ts)
      --workflow-resource=<type>:<id>  Resource to read, as <type>:<id>: dataset:<projectId>.<dataset>,
                                       media-library:<id>, canvas:<id> or dashboard:<id> (overrides sanity.workflow.ts)

DESCRIPTION
  Show the user ID Workflows records for your login. Put the Sanity user ID in user assignee fields.

EXAMPLES
  $ sanity workflows whoami

  $ sanity workflows whoami --json

  $ sanity workflows whoami --workflow-resource dataset:abc123.production

  $ sanity workflows whoami --workflow-resource media-library:mlAbc123
```

<!-- commandsstop -->
