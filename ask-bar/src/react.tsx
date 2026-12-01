import { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { createAskBar, type AskBar as AskBarApi, type AskBarOptions } from './ask-bar';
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
export const AskBar = forwardRef<AskBarApi | null, AskBarProps>(function AskBar({ knock, client, ...options }, ref) {
  const [bar, setBar] = useState<AskBarApi | null>(null);

  useEffect(() => {
    const created = createAskBar(options);
    setBar(created);
    return () => created.destroy();
    // Created once; the effect below applies later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { answers, title, subtitle, placeholder, welcomeTitle, welcomeText, agentName, logo, theme, answerDelay, test, pill, pillLabel, pillQuestion, links } = options;
  useEffect(() => {
    bar?.update({ answers, title, subtitle, placeholder, welcomeTitle, welcomeText, agentName, logo, theme, answerDelay, test, pill, pillLabel, pillQuestion, links });
  }, [bar, answers, title, subtitle, placeholder, welcomeTitle, welcomeText, agentName, logo, theme, answerDelay, test, pill, pillLabel, pillQuestion, links]);

  useEffect(() => {
    bar?.connect(knock, client);
  }, [bar, knock, client]);

  useImperativeHandle(ref, () => bar as AskBarApi, [bar]);
  return null;
});

export type { AskBarApi };
export type { AskBarAnswer, AskBarOptions, ExpandOptions } from './ask-bar';
export type * from './types';
