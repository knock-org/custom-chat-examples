/** Small DOM helpers and the bar's icons. */
type Attrs = Record<string, string | number | boolean | null | undefined>;
/** An element with its attributes (null, undefined and false are left out) and children. */
export declare function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...children: (Node | string | null)[]): HTMLElementTagNameMap[K];
/** Sets or removes an attribute. */
export declare function attr(el: Element, name: string, value: string | boolean | null | undefined): void;
declare const ICONS: {
    readonly arrowUp: "<path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/>";
    readonly chevronDown: "<path d=\"m6 9 6 6 6-6\"/>";
    readonly plus: "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>";
    readonly retry: "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/>";
    readonly sparkles: "<path d=\"M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0l1.58 6.14a2 2 0 0 0 1.44 1.44l6.14 1.58a.5.5 0 0 1 0 .96l-6.14 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z\"/>";
};
/** An icon: a constant of this file, never page text. */
export declare function icon(name: keyof typeof ICONS, size: number, stroke?: number): SVGSVGElement;
export {};
