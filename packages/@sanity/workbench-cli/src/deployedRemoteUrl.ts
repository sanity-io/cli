// Keep this module browser-safe: the generated dashboard runtime imports it.
export function getDeployedRemoteUrl(staging: boolean): string {
  const host = staging
    ? 'workbench--apps--of5p8qpku.run.sanity.work'
    : 'workbench--apps--osyh1iet5.sanity.run'

  return `https://${host}/mf-manifest.json`
}
