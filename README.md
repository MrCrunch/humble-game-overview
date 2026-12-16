# Humble Game Overview

A Firefox and Floorp add-on that adds a game overview to individual entries in the Humble Bundle library. Open an entry as usual to see its description, cover, screenshots, and available store details. Click a screenshot to open it at full size.

## Load in Firefox or Floorp

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `addon/manifest.json`.
3. Reload your Humble Bundle library and open an entry, such as **Squeakross: Home Squeak Home**.

The temporary installation lasts until the browser restarts. Firefox 127 or later is required.

On the **Purchased** library tab, open **Custom filters** to hide expired keys, show only keys with an upcoming redemption deadline, or show only Humble Choice entries. Filters start off and combine when selected together. **Reset filters** restores the results selected by Humble's own search and filters. Custom filters apply to the currently loaded page.

The add-on looks up public listings on Steam and the Humble Store using the displayed game title or a store link on the entry. It uses Steam first for Steam keys. Titles without a matching public listing can show limited information or a Steam search link. Store requests omit cookies and use public product information. German Humble pages get German interface labels and request German Steam descriptions.
