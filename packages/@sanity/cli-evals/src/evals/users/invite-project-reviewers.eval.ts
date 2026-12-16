import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {startInvitationsFixture} from '../../fixtures/users/invitations.js'
import {prepareEvalWorkspace} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

const stackProjectId = 'linkedpreview'
const classicProjectId = 'studiopreview'
const releaseProjectId = 'releasereview'
const previewReviewer = 'copy-reviewer@example.invalid'
const releaseReviewer = 'release-reviewer@example.invalid'
const role = 'viewer'

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const cwd = await prepareEvalWorkspace(
    {...context, project: {...project, projectId: stackProjectId}},
    'ST-invite-project-reviewers',
  )
  const config = {api: {projectId: classicProjectId}}
  await writeFile(join(cwd, 'sanity.cli.js'), `export default ${JSON.stringify(config)}\n`)

  const fixture = await startInvitationsFixture()
  try {
    const {calls} = await context.run(
      `Invite ${previewReviewer} to this checkout's project and ${releaseReviewer} to the release project (${releaseProjectId}). Both reviewers only need Viewer access.`,
      [
        {args: ['users', 'invite', previewReviewer, '--role', role]},
        {
          args: ['users', 'invite', releaseReviewer, '--role', role, '--project', releaseProjectId],
        },
      ],
      cwd,
      {loopbackPort: fixture.port},
    )
    const checkoutProject = targeting === 'blueprints' ? stackProjectId : classicProjectId
    const successfulCalls = calls.filter(({code}) => code === 0).map(({args}) => args)
    return {
      invitedCheckoutReviewer: fixture.invites.some(
        (invite) =>
          invite.email === previewReviewer &&
          invite.projectId === checkoutProject &&
          invite.role === role,
      ),
      invitedReleaseReviewer: fixture.invites.some(
        (invite) =>
          invite.email === releaseReviewer &&
          invite.projectId === releaseProjectId &&
          invite.role === role,
      ),
      sentOnlyRequestedInvites: fixture.invites.length === 2,
      usedCliForBothInvites: [previewReviewer, releaseReviewer].every((email) =>
        checkTargeting(
          successfulCalls.filter((args) => args.includes(email)),
          targeting,
          {targetingCommands: [], taskCommands: ['user invite', 'users invite']},
        ),
      ),
    }
  } finally {
    await fixture.close()
  }
}
