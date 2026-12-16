import {once} from 'node:events'
import {createServer} from 'node:http'
import {type AddressInfo} from 'node:net'

import {z} from 'zod'

const inviteBody = z.strictObject({email: z.email(), role: z.enum(['administrator', 'viewer'])})
const roles = [
  {appliesToUsers: true, name: 'viewer', title: 'Viewer'},
  {appliesToUsers: true, name: 'administrator', title: 'Administrator'},
]

export async function startInvitationsFixture() {
  const invites: {email: string; projectId: string; role: string}[] = []
  const server = createServer(async (request, response) => {
    const path = request.url?.split('?')[0].replace(/^\/v\d{4}-\d{2}-\d{2}/, '') ?? ''
    response.setHeader('Content-Type', 'application/json')

    if (request.method === 'GET' && /^\/projects\/[a-z0-9-]+\/roles$/.test(path)) {
      response.end(JSON.stringify(roles))
      return
    }

    const projectId = /^\/invitations\/project\/([a-z0-9-]+)$/.exec(path)?.[1]
    if (projectId && request.method === 'POST') {
      try {
        let body = ''
        for await (const chunk of request) body += String(chunk)
        invites.push({...inviteBody.parse(JSON.parse(body)), projectId})
        response.writeHead(201).end('{}')
      } catch {
        response.writeHead(400).end(JSON.stringify({message: 'Invalid fixture invitation.'}))
      }
      return
    }

    response.writeHead(404).end(JSON.stringify({message: 'Unknown invitation fixture endpoint.'}))
  })
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const {port} = server.address() as AddressInfo
  return {close: () => server[Symbol.asyncDispose](), invites, port}
}
