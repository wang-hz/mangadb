# Reader Interaction Decisions

## Reading options

The reader sheet and the settings screen share a two-by-two mode selector.
Horizontal paging, vertical paging, vertical scrolling and horizontal scrolling
are combinations of the synced reading mode and the local axis for that mode.
Each mode remembers its axis and its horizontal reading direction. Older
preferences keep their saved values and default to horizontal paging and
vertical scrolling. Settings changes apply immediately and roll back on failure.

- Paging defaults to a single image. Automatic pairing shows two images when
  the window is wider than it is tall. The first image has its own screen by
  default. Any unpaired image is centered. Vertical turns advance downwards,
  with the selected page order applied inside each pair.
- Tap the outer 32% along the paging axis to turn, or the center to toggle
  controls. Zooming either page locks gesture navigation until all images
  return to fit. A deliberate jump resets zoom.
- Vertical strips use the available width and horizontal strips use the available
  height. The app caps the default at 900 points, narrow at 720 and wide at
  1125. Full uses the entire available dimension. Gaps are 0, 8 or 16 points.
- Exact jumps and layout changes retain the selected original page. A turn
  saves the first logical page in the new spread, or the last source page for
  the final spread. See [reading progress](../docs/reading-progress.md).

## Page turns

- Choose None, Slide, Cover, Reveal or Fade in either settings view. Cover slides
  the next spread over the current one. Reveal moves the current spread away.
  Slide moves both together and is the default. Fast, Standard and Slow take
  150, 250 and 400 ms respectively. The default is Standard.
- Changing the effect or speed plays a sample in the
  [animation settings](../docs/reader/app-animation.png). Tap the sample to replay it.
  System reduced motion makes the preview and reader switch instantly while
  keeping the selected preferences. None hides the speed selector.
- Only the current spread and its immediate neighbors are mounted. Dragging
  moves a whole spread along the reading axis. Release after a quarter of the
  viewport, or flick at least 24 points at 600 points per second or faster
  in the same direction. Shorter drags return to the original spread. Timing
  scales with the distance remaining.
- Taps and buttons animate one turn and queue at most one further turn.
  Confirmation updates the logical page once. Interrupting a transition drops
  pending input and retains the confirmed page. Numeric jumps, progress,
  thumbnails and position restoration go directly to the selected page.

## Floating reading controls

- All four options share a dark floating header and bottom panel inside the safe area.
  The bottom panel holds progress, numeric page jump and thumbnails. The top bar opens settings.
  Paged mode also exposes previous/next buttons; controls have 44-point touch targets.
- The panel scrolls vertically when space is limited, including at the last page.
  Reader settings and page jump use the same dark palette. Settings show the current
  reading mode; selecting a mode there also updates the saved device default, with
  rollback to the prior active mode if saving fails.
- The virtualized thumbnail strip centers the current page. Selecting a thumbnail
  jumps through the reader's existing navigation path and resets zoom.
- Horizontal RTL reverses thumbnails and the progress track while retaining
  logical page indices for storage and accessibility. Both vertical modes use
  increasing page order.
- Online thumbnails use the authenticated `thumb=1` endpoint and existing cache
  identity. Downloads use local files, never a network fallback. Failed or missing
  thumbnails retain a selectable page-number placeholder.
- Interacting with thumbnails or progress pauses auto-hide. Releasing the control
  restarts the configured timeout.

## Image gestures

- The reader uses the Expo SDK 55-compatible Gesture Handler, Reanimated, and
  Worklets versions.
- Pinch zoom is bounded from 1× to 4×. One-finger image panning is enabled only
  after zooming.
- While an image is zoomed, page dragging or continuous scrolling is disabled.
  Resetting to fit re-enables normal page navigation.
- Double tap can be disabled or configured to toggle between fit and 2×/3×. A
  visible 44×44 reset control and accessibility increment/decrement actions
  provide non-gesture alternatives.
- Zoom animation duration becomes zero when the operating system requests
  reduced motion.
- Custom touch gestures are disabled while a screen reader is active. Labeled
  image actions and the reader's existing navigation controls remain available.

## Android volume-key paging

Volume-key paging is deferred. Expo and React Native do not expose a supported
JavaScript volume-key event for this SDK. Implementing it would require custom
native interception and decisions about whether the app may consume or restore
system volume changes. It can also conflict with TalkBack and users who expect
the physical keys to control media or accessibility volume.

Reconsider this only behind a default-off preference after a maintained native
implementation is selected and physical Android testing covers:

- short and long presses without changing system volume;
- background/foreground listener cleanup;
- TalkBack and media playback behavior;
- key-repeat paging bounds and zoom-state conflicts.

## Completion and navigation

- In every reading mode, iOS back navigation uses the native left-edge gesture.
  Full-screen back gestures are explicitly disabled for the reader, including
  on iOS 26, to avoid accidental exits while reading or scrolling.
- Reaching the last active page automatically saves completion after pending
  position writes. Restoring a page that shares a screen with the final page
  leaves the position unchanged.
- The information sheet offers `返回漫画` and `返回列表`. Both actions save the
  active page before leaving and allow a retry if the save fails.
- `返回漫画` pops to the adjacent current-manga detail, or replaces a directly
  opened reader with that detail. `返回列表` pops both the reader and adjacent
  detail to preserve the original list's state. A reader opened directly from
  reading history pops back to that tab. Missing list history falls back to the
  manga library. The ordinary reader back button retains its existing behavior.
- Tabs are ordered `漫画`, `标签`, `历史记录`, `设置`, with `漫画` opening at startup.
  Reading history lists up to 100 visible reading and completed records for the
  current account and server, newest first. Downloads live under Settings,
  alongside account/server, reading preferences, and diagnostics; download
  preferences are a further subpage of Downloads.
