import { type CSSProperties } from 'react';
import { type Embed, type EmbedOptions } from './embed';
import type { KnockChatClient, KnockLike } from './types';
export interface KnockEmbedProps extends EmbedOptions {
    /** `knock` from `@knock-ai/sdk`. */
    knock: KnockLike;
    /** The headless client Knock gives your `headless` function. null until then. */
    client: KnockChatClient | null;
    className?: string;
    /** Give it a height: the chat fills the element. */
    style?: CSSProperties;
}
/** The embedded chat for React: it fills its element. The ref is its API: `focus()`. */
export declare const KnockEmbed: import("react").ForwardRefExoticComponent<KnockEmbedProps & import("react").RefAttributes<Embed | null>>;
export type { Embed, EmbedOptions, Labels } from './embed';
export type * from './types';
