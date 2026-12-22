/**
 * Prints an HTML document using a hidden same-origin iframe so the browser's
 * native Print / Save as PDF dialog opens reliably without triggering pop-up
 * blockers or `window.open(..., "noopener")` null returns.
 */
export function printHtmlDocument(html: string): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";

  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const frameDoc = iframe.contentDocument ?? frameWindow?.document;

  if (!frameWindow || !frameDoc) {
    iframe.remove();
    return false;
  }

  const cleanup = () => {
    try {
      iframe.remove();
    } catch {
      // Ignore if already removed
    }
  };

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    try {
      frameWindow.focus();
      frameWindow.print();
    } finally {
      setTimeout(cleanup, 60_000);
    }
  };

  frameWindow.addEventListener("afterprint", cleanup, { once: true });

  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  setTimeout(triggerPrint, 150);
  return true;
}
