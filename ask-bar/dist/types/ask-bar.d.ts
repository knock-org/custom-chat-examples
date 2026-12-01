import type { KnockChatClient, KnockLike } from './types';
/** A prewritten answer. A page button with `data-knock-ask="<its id>"` shows it; nothing goes to the agent. */
export interface AskBarAnswer {
    /** Shown as the visitor's question. */
    question: string;
    /** Markdown text (bold, links, `code`, bullets), or nodes of your page, which the bar copies. */
    answer: string | Node;
    /** List the question in the suggestions ("+" and the chips). Default true. */
    suggest?: boolean;
}
export interface AskBarOptions {
    /** The prewritten answers, by id. */
    answers?: Record<string, AskBarAnswer>;
    /** The panel's title. Default "Ask AI". */
    title?: string;
    /** The line under the title. */
    subtitle?: string;
    placeholder?: string;
    welcomeTitle?: string;
    welcomeText?: string;
    /** The name on the prewritten answers, until the agent's own name is known. Default "AI". */
    agentName?: string;
    /** Your logo (https URL): the bar, the panel's header and the agent's avatar. */
    logo?: string | null;
    theme?: 'light' | 'dark' | 'auto';
    /** How long "typing…" shows before a prewritten answer, in ms. 0: at once. Default 700. */
    answerDelay?: number;
    /**
     * Magic links a button can pick by name: `data-knock-chat-link="sales"` opens the chat on `links.sales`. The names
     * are yours; the ids come from this config (code), never from the page's markup.
     */
    links?: Record<string, string>;
    /** Shows a "Test" tag in the header. */
    test?: boolean;
    /** The "Ask AI" pill on elements with `data-knock-about`. Default true. */
    pill?: boolean;
    /** The pill's label. Default "Ask AI". */
    pillLabel?: string;
    /** The question the pill fills in. `{subject}` is the element's `data-knock-about`. Default "Tell me about {subject}." */
    pillQuestion?: string;
    /** Where the bar draws itself. Default <body>. */
    container?: HTMLElement;
}
export interface ExpandOptions {
    /** Fills the field. Never sent. */
    draft?: string;
    /** Opens the suggestions. */
    menu?: boolean;
    /** What takes the focus. By default the field with a mouse, the title on a touch screen (no keyboard pops up). */
    focus?: 'input' | 'title' | 'menu';
}
export interface AskBar {
    readonly element: HTMLElement;
    /** Expands the bar into the chat. */
    expand(options?: ExpandOptions): void;
    collapse(): void;
    /** Shows a prewritten answer: its question as the visitor's, then the answer. False when there is no such id. */
    ask(answerId: string): boolean;
    /**
     * Gives the bar the Knock chat: `knock` is `window.Knock` or the SDK's `knock`, `client` the headless client. Call it
     * with `knock` alone as soon as you have it, and again with the client when Knock gives it.
     */
    connect(knock: KnockLike, client?: KnockChatClient | null): void;
    update(options: Omit<AskBarOptions, 'container'>): void;
    destroy(): void;
}
/**
 * The Ask bar: a prompt bar at the foot of the page that widens into the chat. Buttons of the page show prewritten
 * answers in it, and what the visitor writes goes to the Knock agent. Drawn on Knock's headless chat client.
 */
export declare function createAskBar(initial?: AskBarOptions): AskBar;
