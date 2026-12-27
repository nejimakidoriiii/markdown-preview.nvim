import { attach, Attach, NeovimClient } from '@chemzqm/neovim'

const logger = require('../util/logger')('attach') // tslint:disable-line

interface IBufferEvent {
  bufnr: number
  combineOnly?: number
}

interface IApp {
  refreshPage: (event: IBufferEvent) => Promise<void>
  deleteBuffer: (event: IBufferEvent) => void
  closePage: (event: IBufferEvent) => void
  closeAllPages: () => void
  openBrowser: (event: IBufferEvent) => Promise<void>
}

interface IPlugin {
  init: (app: IApp) => void
  nvim: NeovimClient
}

export default function (options: Attach): IPlugin {
  const nvim: NeovimClient = attach(options)
  let app: IApp

  nvim.on(
    'notification',
    async (method: string, args: IBufferEvent[] | IBufferEvent) => {
      if (!app) return
      const event = Array.isArray(args) ? args[0] : args
      if (method === 'refresh_content') {
        await app.refreshPage(event)
      } else if (method === 'close_page') {
        app.closePage(event)
      } else if (method === 'delete_buffer') {
        app.deleteBuffer(event)
      } else if (method === 'open_browser') {
        await app.openBrowser(event)
      }
    }
  )

  nvim.on('request', (method: string, args: any, resp: any) => {
    if (app && method === 'close_all_pages') app.closeAllPages()
    resp.send()
  })

  nvim.channelId
    .then(async (channelId) => {
      await nvim.setVar('mkdp_node_channel_id', channelId)
    })
    .catch((e) => {
      logger.error('channelId: ', e)
    })

  return {
    nvim,
    init: (param: IApp) => {
      app = param
    },
  }
}
