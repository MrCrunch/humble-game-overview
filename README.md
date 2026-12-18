# Foreword

Humble’s new UI was too daft for my liking. I mean, what on earth were you thinking?!

Anyway, thanks to the *wonders of modern technology* (aka AI), 
I’ve spent a few tokens and had this add-on created. 

Feel free to use the add-on or my code, and suggest changes, but it’d be nice if you could give me a mention. Have fun!

# Humble Game Overview

A Firefox and Floorp add-on that adds a game overview to individual entries in the Humble Bundle library. Open an entry as usual to see its description, cover, screenshots, and available store details. Click a screenshot to open it at full size.

![Humble library dashboard and custom filters in Floorp](screenshots/overview.png)
![Humble library Game Info in Floorp](screenshots/game-info.png)

## Features

### Game overview

- Game descriptions, cover art, and clickable screenshots.
- Steam developer, release date, genres, and supported platforms when available.
- Direct links to the matching Steam or Humble Store listing.

### Custom library filters

On the **Purchased** library tab, open **Custom filters** to:

- Hide expired keys.
- Show only keys with an upcoming redemption deadline.
- Show only Humble Choice entries.

Filters start off, can be combined, and apply to the currently loaded page alongside Humble's search and filters. **Reset filters** restores the results selected by Humble's own controls.

### Library dashboard (v0.3.0)

The dashboard appears on the Purchased tab above the library results:

- **Expiring soon** lists upcoming redemption deadlines in date order. Choose a window of 7, 30, 90, 180, or 365 days.
- **Recent games** displays 4, 8, or 12 entries in Humble's current sort order. Select Humble's newest-first sort to see the latest purchases.
- Deadline badges display the redemption date and days remaining. Amber identifies an upcoming deadline, while red marks keys due within seven days.
- Click any game in the dashboard to open its library entry. Dashboard display preferences are remembered for the browser tab session.

The dashboard reads the currently loaded library results independently of the add-on's custom filters.

## Load in Firefox or Floorp

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `addon/manifest.json`.
3. Reload your Humble Bundle library and open an entry, such as **Squeakross: Home Squeak Home**.

The temporary installation lasts until the browser restarts. Firefox 127 or later is required. If the add-on is already loaded, click **Reload** in the debugging page and refresh Humble Bundle.

## Data sources and localization

The add-on looks up public listings on Steam and the Humble Store using the displayed game title or a store link on the entry. It uses Steam first for Steam keys. Titles without a matching public listing can show limited information or a Steam search link. Store requests omit cookies and use public product information. German Humble pages get German interface labels and request German Steam descriptions.
