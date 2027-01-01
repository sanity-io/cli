import {type MintedProject} from '../../services/mintProject.js'

export interface NewProjectResult {
  apiHost: string
  claimApiUrl: string
  claimToken: string
  claimUrl: string
  dataset: string
  expiresAt: string
  projectId: string
  terms: {
    notice: string
    url: string
  }
}

export function toNewProjectResult(project: MintedProject): NewProjectResult {
  return {
    apiHost: project.apiHost,
    claimApiUrl: project.claimApiUrl,
    claimToken: project.claimToken,
    claimUrl: project.claimUrl,
    dataset: project.datasetName,
    expiresAt: project.expiresAt,
    projectId: project.resourceId,
    terms: {notice: project.termsNotice, url: project.termsUrl},
  }
}
