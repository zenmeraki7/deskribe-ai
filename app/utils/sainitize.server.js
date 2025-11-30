// app/utils/sanitize.server.js

import DOMPurify from "isomorphic-dompurify";
import { JSDOM } from "jsdom";

// Create a clean JSDOM window for DOMPurify to run server-side safely
const window = new JSDOM("").window;
const purify = DOMPurify(window);

/**
 * Server-safe HTML sanitizer used across the backend.
 */
export function sanitizeHTML(html) {
  return purify.sanitize(html, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "ul",
      "li",
      "strong",
      "b",
      "em",
      "i",
      "h1",
      "h2",
      "h3",
      "h4",
      "ol",
    ],
    ALLOWED_ATTR: [],
  });
}
