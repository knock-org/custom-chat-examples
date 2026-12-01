/** The things the pill asks about: `data-knock-about="<subject>"`. */
export declare const THING = "[data-knock-about]";
export interface AskPill {
    setEnabled(on: boolean): void;
    setLabel(label: string, logo: string | null): void;
    destroy(): void;
}
/**
 * "Ask AI" on the cursor. On a thing (`data-knock-about`) a small pill floats to the top corner on the inline end of a
 * stroke drawn around it, and waits there, clickable, while the pointer is on the thing or on the pill. The stroke glides
 * from thing to thing. In a zone (`data-knock-ask-zone`) the pill trails the pointer between things. The moves are
 * critically damped springs, in one requestAnimationFrame loop that runs only while something moves. On a touch screen a
 * long press brings the pill to the thing's corner. The thing's own click is untouched: the pill is an overlay of its
 * own, and only the click that ends a long press is swallowed.
 */
export declare function createAskPill(layer: HTMLElement, onAsk: (thing: HTMLElement) => void): AskPill;
