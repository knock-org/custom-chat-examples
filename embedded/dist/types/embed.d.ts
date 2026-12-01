import type { KnockChatClient, KnockLike } from './types';
/** The embed's own words. `{name}` and `{app}` are filled in. Knock's own words (the tab a handoff opens) are `strings` in the chat's options. */
export declare const LABELS: {
    connecting: string;
    reconnecting: string;
    unavailable: string;
    typing: string;
    placeholder: string;
    send: string;
    notSent: string;
    retry: string;
    edited: string;
    joined: string;
    teammate: string;
    imageFailed: string;
    bookingFailed: string;
    continueOn: string;
    continuedOn: string;
    tapToOpen: string;
    waiting: string;
    notOffered: string;
    openFailed: string;
};
export type Labels = typeof LABELS;
export interface EmbedOptions {
    /** The header's title. Default: the agent's name. */
    title?: string;
    /** The line under the title. */
    subtitle?: string;
    /** Your logo (https URL): the header, and the agent's picture until the conversation gives one. */
    logo?: string | null;
    theme?: 'light' | 'dark' | 'auto';
    /** Shows a "Test" tag in the header. */
    test?: boolean;
    /** Named magic links for buttons: data-knock-chat-link="sales" opens the chat on links.sales. */
    links?: Record<string, string>;
    /** The embed's words (see LABELS). */
    labels?: Partial<Labels>;
}
export interface Embed {
    readonly element: HTMLElement;
    /** Gives the embed the Knock chat: `window.Knock` or the SDK's `knock`, then the headless client. */
    connect(knock: KnockLike, client?: KnockChatClient | null): void;
    update(options: EmbedOptions): void;
    /** Scrolls the embed into view and puts the cursor in its field. */
    focus(): void;
    destroy(): void;
}
/**
 * The Knock chat drawn inside an element of your page, on Knock's headless client: every part type, booking, a rep
 * who joins, failed messages, and Continue on Telegram or Slack with all its results. The embed tells Knock it is
 * shown (open) while at least a third of it is on screen and the tab is visible, and hidden (close) otherwise, so
 * replies that come while it is out of view count as unread.
 */
export declare function createEmbed(container: HTMLElement, initial?: EmbedOptions): Embed;
