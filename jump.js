// The web font and the formulas change the height of a page while it loads.
// Keep a heading that was linked to in place until then, or until the reader scrolls.
const linked = location.hash && document.getElementById(location.hash.slice(1));

if (linked) {
    const align = () => linked.scrollIntoView({ behavior: 'instant' });
    const watch = new ResizeObserver(align);
    const stop = () => watch.disconnect();
    watch.observe(document.body);
    for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
        addEventListener(event, stop, { once: true, passive: true });
    }
    addEventListener('load', () => document.fonts.ready.then(() => setTimeout(stop, 1500)));
}
