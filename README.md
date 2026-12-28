# AudioCodes Bot API SDK

[![npm](https://img.shields.io/npm/v/@audiocodes/ac-bot-api)](https://www.npmjs.com/package/@audiocodes/ac-bot-api)

AudioCodes [Voice AI Connect](https://techdocs.audiocodes.com/voice-ai-connect) is a platform that
bridges telephony systems with traditional chat bots and conversational AI bots. It allows
businesses to automate customer interactions, enhance engagement, and streamline workflows.

This package provides a WebSocket client for the
[AudiCodes Bot API](https://techdocs.audiocodes.com/voice-ai-connect/#Bot-API/ac-bot-api-mode-websocket.htm),
enabling developers to create bots that can interact with users in real-time over WebSocket connections.

## AC Bot API WebSocket short overview
AC Bot API is a protocol that allows developers to create bots that can interact with users in
real-time over WebSocket connections. It provides a way to send and receive text or voice over
WebSocket connections.<br><br>

## How to use
The `BotConversationWebSocket` emits the following events:

- **`conversation.start`**: Emitted when a session is initiated.
- **`userStream`**: Emitted when a user stream starts, providing the audio stream and message details.
- **`turnEndDetected`**: Emitted when VAIC detects the end of a speaker's turn, with its `participant` and `reason`.
- **`activity`**: Emitted when an activity is received.
- **`end`**: Emitted when the conversation ends.
- **`error`**: Emitted when an error occurs during message sending.

Here is a sample:
```typescript
import {
  BotConversationWebSocket,
  BotApiWebSocket,
  BotActivity,
  BotActivityEventName,
  BotActivityType
} from '@audiocodes/ac-bot-api';

class TextEchoBot {
  constructor(private botConversation: BotConversationWebSocket) {
    this.botConversation.on('activity', (activity: BotActivity) => {
      this.handleActivity(activity);
    });
    this.botConversation.on('end', (activity) => {
      console.log('Conversation ended:', activity);
    });
  }

  private handleActivity(activity: BotActivity) {
    console.log('Received activity:', JSON.stringify(activity));
    if (activity.type === 'event') {
      if (activity.name === BotActivityEventName.start) {
        this.botConversation.playTextMessage('Welcome to sample webSocket Bot! How can I assist you today?');
        return;
      }
    }
    if (activity.type === 'message' && activity.text) {
      // delete trailing period
      const request = activity.text.toLowerCase().replace(/\.$/u, '');
      if (request === 'disconnect') {
        return this.botConversation.sendActivity([{
          type: BotActivityType.event,
          name: BotActivityEventName.hangup
        }]);
      }
      return this.botConversation.playTextMessage(activity.text);
    }
  }
}

const api = new BotApiWebSocket().listen({
  port: 8081,
  token: process.env.ACCESS_TOKEN || 'TOKEN'
}, () => {
  console.info(`Bot API listening on port ${api.port}`);
});

api.on('conversation', (conversation: BotConversationWebSocket, { initiateMessage }) => {
  console.info(`New conversation started. caller: ${initiateMessage.caller}`);
  new TextEchoBot(conversation);
});

```

## Playing audio

`playAudio(stream, options)` streams audio to the platform: it sends `playStream.start`, a
`playStream.chunk` per chunk of the `Readable`, and `playStream.stop` when the stream ends.

It returns a `PlayStreamHandle`:

```typescript
const handle = botConversation.playAudio(audioStream, {
  targetPlayer: 'agent',
  activityParams: { overrideTurnId: turnId }
});

console.info(`playing on stream ${handle.streamId}`);

// Set before the stream ends - the parameters are read when the stream emits 'end',
// not when the bot calls end(), so they may be updated while the audio is still playing.
handle.setStopParams({ altText: synthesizedText, overrideTurnId: turnId });
audioStream.end();
```

- `handle.streamId` is the id used in every message of this stream.
- `handle.setStopParams({ altText, overrideTurnId })` sets the parameters sent with
  `playStream.stop`. The last call wins; the values are read when the stream ends, so a bot
  that only knows the full text once synthesis finishes can set them at that point.
- `overrideTurnId` on `playStream.start` goes in `options.activityParams`, like any other
  activity parameter. On `playStream.stop` it is a stop parameter of its own.
- `altText` describes the played audio in the transcript - on the start message for text
  known up front, on the stop message for text known only at the end. The platform uses the
  stop `altText` only when the start message carried none, so pass it in one place, not both.

- `playStream.stop` is sent once, when the stream emits `end` or `error`, with the stop
  parameters set by then. An errored stream thus still gets its `altText` and `overrideTurnId`
  to the transcript.

## Playing text and URLs

```typescript
botConversation.playTextMessage('Your flight is at 10:30', { overrideTurnId: turnId });
botConversation.playUrl('https://example.com/prompt.wav', { overrideTurnId: turnId, playUrlAltText: 'Welcome' });
```

- The second argument is the activity's `activityParams` (type `ActivityParams`).
  `overrideTurnId` ties the transcript line to that turn instead of the current one.
- `playUrl(url, params)` sends a `playUrl` event with `playUrlUrl` set to `url`; other
  parameters such as `playUrlAltText` and `playUrlMediaFormat` go in `params`.

## Sending speech results

```typescript
botConversation.sendHypothesis('Hello World', participant);
botConversation.sendRecognition('Hello World.', 0.95, participant, {
  overrideTurnId: turnId,
  speechStartTime: '2026-12-23T15:56:13.277Z'
});
```

- `overrideTurnId` attaches the recognition to a specific transcript turn. It is omitted
  from the message when not given.
- `speechStartTime` is when the speech started, as an ISO time in UTC (`date.toISOString()`).
  It is omitted from the message when not given. It needs a VAIC version that supports it to
  affect the transcript.
- The text is sent as the caller wrote it. Since 0.14.0 `sendHypothesis` and
  `sendRecognition` no longer lowercase it, so the transcript shows what was said the way
  the STT wrote it, in the same case as its translation.

See more detailed example in AudioCodes Bot samples [repository](https://github.com/ac-voice-ai/ac-api-samples)
