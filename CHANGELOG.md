# Changelog

## 0.15.0

### Added

- `ActivityParams` type, with `overrideTurnId`, for the `activityParams` of activities and of
  `playAudio` options. Any other key is still accepted.
- `playUrl(url, params?)` sends a `playUrl` event, with `playUrlUrl` set to `url`.
- `playTextMessage` takes `ActivityParams`, so `overrideTurnId` on a message is typed.
- `RecognitionOptions` has `speechStartTime`, an ISO time in UTC, sent on
  `userStream.speech.recognition` when set.
- `turnEndDetected` event, with `{ participant, reason }`, emitted on
  `userStream.speech.turnEndDetected`. The message used to be dropped as unknown.
- New exported type: `TurnEndDetectedEvent`.

### Fixed

- `playAudio` listens for the stream's `error` from the start. An error used to be unhandled
  until the stream ended, and an errored stream sent no `playStream.stop`. It now sends one,
  with the stop parameters, and never more than one.

## 0.14.0

### Breaking

- `sendHypothesis` and `sendRecognition` no longer lowercase the text. It is sent as given, so the
  transcript shows what was said the way the STT wrote it, in the same case as its translation. Bots that
  relied on the lowercasing must lowercase the text themselves.

### Added

- `playAudio` returns a `PlayStreamHandle` with the stream's `streamId` and `setStopParams()`. The
  parameters (`altText`, `overrideTurnId`) are sent with `playStream.stop`. They are read when the stream
  emits `end`, not when the bot calls `end()`, so a bot may set them while the audio is still playing. The
  last call wins.
- `sendRecognition` takes an optional fourth argument, `RecognitionOptions`, with `overrideTurnId`. When
  set, it is sent at the top level of the message and in its `activityParams`; when not set, nothing is
  added.
- New exported types: `PlayStreamHandle`, `PlayStreamStopParams`, `RecognitionOptions`.

`overrideTurnId` on `playStream.start` goes in `options.activityParams`, like any other activity
parameter.
