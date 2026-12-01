/**
 * The Ask bar in a React app that installs @knock-ai/sdk. Copy ask-bar/src into your app (here: ./ask-bar).
 *
 *   npm install @knock-ai/sdk
 *   import './ask-bar/ask-bar.css';
 */
import { useSyncExternalStore } from 'react';
import { knock } from '@knock-ai/sdk';
import type { KnockChatClient } from '@knock-ai/sdk';
import { AskBar } from './ask-bar/react';
import type { AskBarAnswer, KnockLike } from './ask-bar/react';

// ---------- knock-chat.ts: once, at app start ----------
let client: KnockChatClient | null = null;
const listeners = new Set<() => void>();

knock.init({
  tagId: 'YOUR_TAG_ID',
  chat: {
    magicLinkId: 'YOUR_MAGIC_LINK_ID',
    agentName: 'Acme AI', // the same name as on the prewritten answers
    starters: ['Can I see a demo?'],
    // Headless: Knock draws nothing and hands the conversation to the Ask bar.
    headless: setKnockChat,
  },
});

export function setKnockChat(next: KnockChatClient): void {
  client = next;
  for (const listener of listeners) listener();
}

/** The headless client: null until Knock has loaded the chat. */
export function useKnockChat(): KnockChatClient | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => client,
    () => null,
  );
}

// ---------- App.tsx ----------
const ANSWERS: Record<string, AskBarAnswer> = {
  pricing: {
    question: 'How does pricing work?',
    answer: 'Acme is priced **per seat**, billed yearly.\n- **Starter**: up to 5 seats\n- **Growth**: unlimited seats',
  },
  crm: {
    question: 'Which CRMs do you support?',
    answer: '**HubSpot** and **Salesforce**, both ways.',
  },
};

export function App() {
  const chat = useKnockChat();
  return (
    <main>
      <h1>Turn every website visit into a conversation.</h1>
      {/* A prewritten answer: shown at once, nothing goes to the agent. */}
      <button data-knock-ask="pricing">How does pricing work?</button>
      {/* The agent: opens the chat and sends this for the visitor. */}
      <button data-knock-chat data-knock-send="I'd like a demo.">Book a demo</button>

      <AskBar knock={knock as unknown as KnockLike} client={chat} title="Ask Acme" agentName="Acme AI" placeholder="Ask Acme anything…" answers={ANSWERS} />
    </main>
  );
}
