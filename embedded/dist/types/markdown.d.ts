/**
 * A small part of Markdown, enough for a chat reply: paragraphs, bullets, bold, links and inline code.
 * It builds DOM nodes and never inserts the text as HTML. Plain text (the visitor's) keeps its line breaks.
 */
export declare function renderText(text: string, markdown: boolean): DocumentFragment;
