# PageSpeed & Accessibility Improvements (23 Nov 2026)

## Changes

1. The existing homepage navbar and hero HTML are inlined at Vite dev/build time (`vite.config.js`). Components remain editable in `public/components/navbar.html` and `hero.html`; they are not copied to `index.html`. This enables early discovery of the first hero image and avoids waiting for JavaScript and two fetches to paint the above-the-fold content. Other pages continue using the normal component system.
2. Removed a request for the absent `public/components/blog.html` from `index.html`. There was no blog component to display, so no visible section was deleted.
3. Made dedicated AVIF-compressed desktop hero assets (quality=60, original 2,048px dimensions). Preserved the original images for other use. Added appropriately sized AVIF thumbnails to the homepage industry cards, engineers photo and navigation/footer logo. Original full-size images are preserved. Industry card images now lazy-load and have intrinsic dimensions.
4. Fixed missing labels on four footer social links. Increased clickable areas for hero/review pagination without substantially changing the visible dots. Improved project badge and professional services text contrast.

## Build & check

Run `npm ci`, `npm run build`, then `npm run preview`; test `/index.html` and `/` on desktop/mobile. Check the hero slideshow, navbar menus, review navigation, all sections, contact links and product pages. Deploy the **contents of `dist/`** to the domain and run PageSpeed Insights against the deployed URL. Scores change with network/device/caching and can differ from Lighthouse localhost results.

No unverified performance score is claimed here.
