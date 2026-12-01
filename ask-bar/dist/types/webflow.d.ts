/**
 * The Ask bar for a site that loads the Knock tag (Webflow, or any page without a build step): one <script>, one
 * stylesheet, and a JSON config in the page. See README.md, "Webflow".
 */
import { createAskBar, type AskBar, type AskBarOptions } from './ask-bar';
export interface PageConfig extends Omit<AskBarOptions, 'container'> {
    /** The magic link the chat runs on. Without it, your Knock tag's own chat link, if Knock set one. */
    magicLinkId?: string;
    /** Suggested first messages that go to the agent (up to 4). */
    starters?: string[];
    /** Knock's test mode: a scripted conversation, nothing goes to Knock, any origin works. */
    test?: boolean;
    /** Your company's name, in Knock's messages (the greeting, the tab "Continue on" opens). */
    brandName?: string;
}
declare global {
    interface Window {
        Knock?: unknown;
        KnockAskBarConfig?: PageConfig;
        KnockAskBar?: typeof api;
    }
}
declare function start(config?: PageConfig): AskBar;
declare const api: {
    create: typeof createAskBar;
    start: typeof start;
    bar: AskBar | null;
};
export {};
