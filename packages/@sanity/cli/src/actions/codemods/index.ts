import {dashboard} from './dashboard.js'
import {dashboardViewsV1} from './dashboardViewsV1.js'
import {deskRename} from './deskRename.js'
import {partsTypeDirective} from './partsTypeDirective.js'
import {reactIconsV3} from './reactIconsV3.js'
import {studioV7} from './studioV7.js'

export const codemods = {
  dashboard,
  'dashboard-views-v1': dashboardViewsV1,
  deskRename,
  partsTypeDirective,
  reactIconsV3,
  'studio-v7': studioV7,
}
