/**
 * The Knock chat's headless client, as `@knock-ai/sdk` and the Knock tag give it to a `headless` function.
 * A copy of the published contract (developers.knock-ai.com/sdk/chat/headless), so this package needs no dependency.
 */
export interface KnockChatClient {
    getState(): KnockChatConversation;
    subscribe(listener: () => void): () => void;
    send(text: string): boolean;
    retry(messageId: string): void;
    resolveAction(actionId: string): Promise<KnockChatActionResult> | void;
}
export interface KnockChatConversation {
    status: 'ready' | 'connecting' | 'reconnecting' | 'unavailable';
    messages: readonly KnockChatMessage[];
    typing: KnockChatPerson | null;
    starters: readonly string[];
    unread: number;
    continueOn?: readonly KnockChatContinueOption[];
    continuedOn?: KnockChatContinuedOn | null;
}
export interface KnockChatContinueOption {
    channel: string;
    actionId: string;
}
export interface KnockChatContinuedOn {
    channel: string;
    at: number;
    url: string | null;
    actionId: string | null;
}
export type KnockChatActionResult = {
    status: 'opened';
} | {
    status: 'blocked';
    open(): void;
    expiresAt: number | null;
} | {
    status: 'failed';
    reason: string;
};
export interface KnockChatMessage {
    id: string;
    author: KnockChatPerson;
    at: number;
    parts: readonly KnockChatPart[];
    status: 'sending' | 'sent' | 'failed';
    edited: boolean;
}
export type KnockChatPart = {
    type: 'text';
    text: string;
} | {
    type: 'image';
    url: string;
    alt: string;
} | {
    type: 'actions';
    actions: readonly KnockChatAction[];
} | {
    type: 'joined';
};
export interface KnockChatAction {
    id: string;
    label: string;
    primary: boolean;
    kind: string;
}
export interface KnockChatPerson {
    kind: 'visitor' | 'agent' | 'rep';
    name: string | null;
    imageUrl: string | null;
}
/** What the bar needs of `window.Knock` (the Knock tag) or `knock` (`@knock-ai/sdk`): both have this shape. */
export interface KnockLike {
    chat: {
        open(options?: {
            magicLinkId?: string;
        }): void;
        close(): void;
    };
    on(event: 'chat:open' | 'chat:close', handler: () => void): () => void;
}
