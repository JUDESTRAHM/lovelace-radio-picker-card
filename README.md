# Radio Picker Card

A Home Assistant dashboard card for web radio. Pick a speaker (Chromecast, Sonos, any `media_player`), tap a station and it plays there. The card highlights what is playing and has volume, mute and stop for the chosen speaker. Handy for multi-room: kids on one speaker, jazz in the kitchen. No dependencies, one JavaScript file, a visual editor included.

![Radio Picker Card](https://raw.githubusercontent.com/JUDESTRAHM/lovelace-radio-picker-card/main/screenshot.png)

_The screenshot is rendered from a test page with fake media players (see `test/`)._

## Install

HACS: open HACS, search for "Radio Picker Card" under Frontend, download, reload the browser.

Manual: copy `radio-picker-card.js` to `config/www/`, then add a dashboard resource `/local/radio-picker-card.js` of type `JavaScript module`.

## Use

Find stream URLs on [radio-browser.info](https://www.radio-browser.info/).

```yaml
type: custom:radio-picker-card
title: Radio
entities:
  - media_player.kitchen
  - media_player.living_room
links:
  - name: Radio Swiss Jazz
    url: http://stream.srg-ssr.ch/m/rsj/mp3_128
  - name: Calm Radio
    url: http://streams.calmradio.com/api/43/128/stream/;?d=
```

The first speaker that is playing is selected when the card loads, otherwise the first in your list. Speakers that Home Assistant does not know are hidden, with a small note. If a speaker reports no volume, the volume slider and mute button hide for it.

| Option | Default | Meaning |
| --- | --- | --- |
| `entities` | required | `media_player` entities, as ids or as `{entity: media_player.kitchen, name: Kitchen}` to rename the tab. |
| `links` | required | Stations: `name` and `url`. Optional `media_content_type` per station. `stations` is accepted as another name. |
| `title` | | Heading on the card. |
| `media_content_type` | `audio/mp4` | Content type sent with `play_media`. Try `music` or `audio/mpeg` if a speaker will not play a stream. |
| `show_volume` | `true` | Volume slider. |
| `show_mute` | `true` | Mute button. |
| `show_stop` | `true` | Stop button (enabled while playing). |

Stations are played with `media_player.play_media`, so anything your speaker accepts as a media id works (for example a Spotify URI on a speaker that supports it).

## Example dashboard

```yaml
title: Music
views:
  - title: Radio
    sections:
      - type: grid
        cards:
          - type: custom:radio-picker-card
            title: Whole house
            entities:
              - media_player.kitchen
              - media_player.living_room
              - entity: media_player.patio
                name: Outside
            links:
              - name: Radio Swiss Jazz
                url: http://stream.srg-ssr.ch/m/rsj/mp3_128
              - name: SWR 1
                url: http://swr-swr1-bw.cast.addradio.de/swr/swr1/bw/mp3/128/stream.mp3
              - name: Nature Sounds
                url: http://94.23.252.14:8067/stream
```

8 more ready-made views (living room, bedroom, kitchen, cameras, security, energy, mobile) are in the Home Dashboard Layout Pack ($9): https://dashpack.judestrahm.workers.dev/

## Coming from `custom:jukebox-card`

That card (`lukx/home-assistant-jukebox`, "Lovelace Jukebox Card") has not had a commit since January 2022. Its open issues report it broken on recent Home Assistant: "Broken since 2025.5.0" (#32) and "Cannot select speakers, seems some issues due to updates" (#33, August 2025), and the thread under #32 is users trading hand-patched copies of the script. It was never added to the HACS default list, so it has to be installed as a custom repository. This card is an independent rewrite that uses plain buttons instead of the Polymer tabs and buttons the old card relied on. The options carry over unchanged:

1. Change `type: custom:jukebox-card` to `type: custom:radio-picker-card`.
2. Remove the old resource (or uninstall it in HACS) and install this one.
3. Keep your config: it works as is.

| Old option | Here |
| --- | --- |
| `entities` | `entities` (same) |
| `links` (`name`, `url`) | `links` (same) |
| (always `audio/mp4`) | `media_content_type`, default `audio/mp4` |

New: `title`, renaming speaker tabs, per-station content type, hiding volume, mute or stop, and a visual editor.

Differences: the look is not pixel-identical, and the old card's behaviour of sending every station as `audio/mp4` is kept only as the default. Speakers that are unavailable are hidden instead of logging to the console.

This project is not affiliated with the author of that card.

## More cards by the same author

- [Light Popup Sheet Card](https://github.com/JUDESTRAHM/lovelace-light-popup-sheet-card): bottom-sheet light controls.
- [Light Controls Row](https://github.com/JUDESTRAHM/lovelace-light-controls-row): an entities-card row for lights with sliders, picker and buttons.
- [Desk Height Card](https://github.com/JUDESTRAHM/lovelace-desk-height-card): sit/stand desk card with height presets.
- [Room Banner Card](https://github.com/JUDESTRAHM/lovelace-room-banner-card): linkable room banner with live entity glances.
- [Camera Wall Card](https://github.com/JUDESTRAHM/lovelace-camera-wall-card): one big camera plus thumbnails, jumps to motion.
- [Entity Panel Card](https://github.com/JUDESTRAHM/lovelace-entity-panel-card): more-info controls inline.
- [Glance Weather Card](https://github.com/JUDESTRAHM/lovelace-glance-weather-card): compact weather card.
- [Round Sensor Card](https://github.com/JUDESTRAHM/lovelace-round-sensor-card): circular gauge for one sensor.
- [Energy Wheel Card](https://github.com/JUDESTRAHM/lovelace-energy-wheel-card): solar, grid, home and battery wheel.
- [Media Shelf Card](https://github.com/JUDESTRAHM/lovelace-media-shelf-card): browse albums and playlists as a cover grid.
- [ZHA Device Table Card](https://github.com/JUDESTRAHM/lovelace-zha-device-table-card): sortable Zigbee device table.
- [Board Monitor Card](https://github.com/JUDESTRAHM/lovelace-board-monitor-card): single-board computer status over MQTT.
- [Card Gate](https://github.com/JUDESTRAHM/lovelace-card-gate): put any card behind a password or confirm tap.

## Testing

20 jsdom tests run against a mocked `hass` (`npm test`): config validation and the `stations` alias, tabs and station buttons, speaker auto-selection, `play_media` calls with default and custom content types, switching speakers, volume commit and mid-drag updates, mute, stop, highlight updates without rebuilds, speakers without volume, hidden controls, missing entities, and text escaping. A headless Chrome screenshot of the test page was checked by eye. Not tested: a real Home Assistant instance, real speakers (so whether a given speaker accepts a stream with the default content type is untested), and the visual editor inside the real dashboard editor.

## Development

```
npm install
npm test
npm run screenshot
```

MIT licensed.
