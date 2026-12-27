import { Attach, NeovimClient } from '@chemzqm/neovim';
interface IBufferEvent {
    bufnr: number;
    combineOnly?: number;
}
interface IApp {
    refreshPage: (event: IBufferEvent) => Promise<void>;
    deleteBuffer: (event: IBufferEvent) => void;
    closePage: (event: IBufferEvent) => void;
    closeAllPages: () => void;
    openBrowser: (event: IBufferEvent) => Promise<void>;
}
interface IPlugin {
    init: (app: IApp) => void;
    nvim: NeovimClient;
}
export default function (options: Attach): IPlugin;
export {};
