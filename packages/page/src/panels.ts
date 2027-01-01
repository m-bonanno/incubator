import { createRef, type RefObject } from 'react';

// ViraUI draws a menu that is opened from a panel beside that panel, which has the layer 4 while
// the menu has none: it is there, and behind. So each is given a place of its own.

/** The layers of the panel count only inside it. */
export const panels = createRef<HTMLDivElement>();
/**
 * What is added to the body comes after the panels, and so over them. Not an element that is there
 * before: a panel that opens hides those from who listens to the page.
 */
export const overPanels: RefObject<HTMLElement> = {
  get current() {
    return document.body;
  },
};
