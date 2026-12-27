"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const tslib_1 = require("tslib");
const neovim_1 = require("@chemzqm/neovim");
const logger = require('../util/logger')('attach'); // tslint:disable-line
function default_1(options) {
    const nvim = (0, neovim_1.attach)(options);
    let app;
    nvim.on('notification', (method, args) => tslib_1.__awaiter(this, void 0, void 0, function* () {
        if (!app)
            return;
        const event = Array.isArray(args) ? args[0] : args;
        if (method === 'refresh_content') {
            yield app.refreshPage(event);
        }
        else if (method === 'close_page') {
            app.closePage(event);
        }
        else if (method === 'delete_buffer') {
            app.deleteBuffer(event);
        }
        else if (method === 'open_browser') {
            yield app.openBrowser(event);
        }
    }));
    nvim.on('request', (method, args, resp) => {
        if (app && method === 'close_all_pages')
            app.closeAllPages();
        resp.send();
    });
    nvim.channelId
        .then((channelId) => tslib_1.__awaiter(this, void 0, void 0, function* () {
        yield nvim.setVar('mkdp_node_channel_id', channelId);
    }))
        .catch((e) => {
        logger.error('channelId: ', e);
    });
    return {
        nvim,
        init: (param) => {
            app = param;
        },
    };
}
exports.default = default_1;
