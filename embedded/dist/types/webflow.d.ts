/**
 * The embedded chat for a site that loads the Knock tag (Webflow, or any page without a build step): a Div with
 * data-knock-embed, one script, and a JSON config in the page. See README.md, "Webflow".
 */
import { createEmbed, type Embed, type EmbedOptions } from './embed';
export interface PageConfig extends Omit<EmbedOptions, 'test'> {
    /** The magic link the chat runs on. Without it, your Knock tag's own chat link, if Knock set one. */
    magicLinkId?: string;
    /** Knock's test mode: a scripted conversation, nothing goes to Knock, any origin works. A scenario name
     *  (`offline`, `disabled`, `origin-blocked`, `captcha`…) shows that state. */
    test?: boolean | string;
    /** Your company's name, in Knock's own messages (the greeting, the tab a handoff opens). */
    brandName?: string;
    /** The agent's name until the conversation names it. */
    agentName?: string;
    /** Up to 4 suggested first messages, sent to the agent. */
    starters?: string[];
    /** Knock's own words: the tab "Continue on" opens and a booking that fails (developers.knock-ai.com/sdk/chat/how-to). */
    strings?: Record<string, string>;
    /** The visitor's language (BCP 47). Default: the page's <html lang>. */
    locale?: string;
}
declare global {
    interface Window {
        Knock?: unknown;
        KnockEmbedConfig?: PageConfig;
        KnockEmbed?: typeof api;
    }
}
declare function start(config?: PageConfig): Embed | null;
declare const api: {
    create: typeof createEmbed;
    start: typeof start;
    embed: Embed | null;
};
export {};
