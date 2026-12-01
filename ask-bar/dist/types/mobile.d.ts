/** What the expanded bar does on a phone: a modal sheet, a pinned page, and a frame that follows the keyboard. */
export declare const PHONE_QUERY = "(max-width: 639px)";
export declare const matches: (query: string) => boolean;
export declare const finePointer: () => boolean;
export declare const reducedMotion: () => boolean;
export interface PageLock {
    inert: HTMLElement[];
    pin: {
        x: number;
        y: number;
        overflow: string;
        overscroll: string;
        style: Pick<CSSStyleDeclaration, 'position' | 'top' | 'left' | 'right'>;
    } | null;
}
/**
 * While the bar is expanded. The phone's sheet is modal: the rest of the page goes inert. On a touch screen <body> is
 * pinned where it is, since iOS scrolls even an overflow:hidden page to bring a focused field above its keyboard.
 */
export declare function lockPage(root: HTMLElement, sheet: boolean): PageLock;
export declare function unlockPage(lock: PageLock): void;
/**
 * A phone's keyboard: while a field of the bar has focus, the frame follows what is still seen above the keyboard (the
 * visual viewport). Measured against the bar's own fixed root, never window.innerHeight, which iOS can answer with the
 * visual viewport's height under its keyboard. Returns the function that stops it.
 */
export declare function followKeyboard(root: HTMLElement, dock: HTMLElement): () => void;
