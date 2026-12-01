import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from 'react';
import { createEmbed, type Embed, type EmbedOptions } from './embed';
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
export const KnockEmbed = forwardRef<Embed | null, KnockEmbedProps>(function KnockEmbed({ knock, client, className, style, ...options }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const [embed, setEmbed] = useState<Embed | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const created = createEmbed(box.current, options);
    setEmbed(created);
    return () => created.destroy();
    // Created once; the effect below applies later changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { title, subtitle, logo, theme, test, links, labels } = options;
  useEffect(() => {
    embed?.update({ title, subtitle, logo, theme, test, links, labels });
  }, [embed, title, subtitle, logo, theme, test, links, labels]);

  useEffect(() => {
    embed?.connect(knock, client);
  }, [embed, knock, client]);

  useImperativeHandle(ref, () => embed as Embed, [embed]);
  return <div ref={box} className={className} style={style} />;
});

export type { Embed, EmbedOptions, Labels } from './embed';
export type * from './types';
