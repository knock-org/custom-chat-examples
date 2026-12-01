import { type AskBar as AskBarApi, type AskBarOptions } from './ask-bar';
import type { KnockChatClient, KnockLike } from './types';
export interface AskBarProps extends Omit<AskBarOptions, 'container'> {
    /** `knock` from `@knock-ai/sdk`. */
    knock: KnockLike;
    /** The headless client Knock gives your `headless` function. null until then. */
    client: KnockChatClient | null;
}
/**
 * The Ask bar for React. It draws itself on <body>, so render it once, anywhere. The ref is the bar's API:
 * `expand()`, `collapse()` and `ask(answerId)`.
 */
export declare const AskBar: import("react").ForwardRefExoticComponent<AskBarProps & import("react").RefAttributes<AskBarApi | null>>;
export type { AskBarApi };
export type { AskBarAnswer, AskBarOptions, ExpandOptions } from './ask-bar';
export type * from './types';
