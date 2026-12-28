import debug from 'debug';
import { promisify } from 'util';
import WebSocket from 'ws';
import {
  ActivityParams,
  BotActivity,
  BotActivityEventName,
  BotActivityType,
  BotToVaicMessageName,
  MediaFormat,
  PlayAudioOptions,
  PlayStreamHandle,
  PlayStreamStopParams,
  ProtocolMessage,
  RecognitionOptions,
  TurnEndDetectedEvent,
  VaicToBotMessageName,
} from './types.js';
import ee2, { type Listener } from 'eventemitter2';
import { PassThrough, Readable } from 'stream';

const { EventEmitter2 } = ee2;

const log = debug('ac-bot-api');

function redactMessage(message: ProtocolMessage) {
  if (!message.audioChunk)
    return message;
  return {
    ...message,
    audioChunk: `${message.audioChunk.slice(0, 40)}...`
  };
}

declare interface BotConversationEvents {
  on(event: 'conversation.start', listener: (message: ProtocolMessage) => Promise<void>): this | Listener;
  on(event: 'userStream', listener: (stream: PassThrough, options: { message: ProtocolMessage; }) => void): this | Listener;
  on(event: 'turnEndDetected', listener: (event: TurnEndDetectedEvent) => void): this | Listener;
  on(event: 'activity', listener: (activity: BotActivity) => void): this | Listener;
  on(event: 'end', listener: (message?: ProtocolMessage) => void): this | Listener;
  on(event: 'error', listener: (error: Error) => void): this | Listener;
}
export class BotConversationWebSocket extends EventEmitter2 implements BotConversationEvents {
  private ended = false;
  private conversationId = '';
  private mediaFormat = MediaFormat.RAW_LINEAR_16;
  private recordingSeq = 0;
  private sendBackIncomingVoice?: NodeJS.Timeout;
  private userAudio = new Map<string | undefined, PassThrough>();

  constructor(private websocket: WebSocket) {
    super();
    websocket.on('message', async (message) => {
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      const msgStr = message.toString();
      if (msgStr.startsWith('{')) {
        try {
          await this.onJson(JSON.parse(msgStr));
        } catch (err) {
          this.#log('Error parsing JSON message:', msgStr, err);
        }
      }
    });
    websocket.on('close', () => {
      this.#log('connection closed');
      this.close();
    });
    websocket.on('error', (err) => {
      this.#log('connection error:', err);
      this.close();
    });
  }

  #log(...args: unknown[]) {
    log(`[${this.conversationId}]`, ...args);
  }

  playAudio(stream: Readable, options?: PlayAudioOptions): PlayStreamHandle {
    const currentId = `play-${this.recordingSeq++}`;
    let streamEnded = false;
    let stopSent = false;
    let stopParams: PlayStreamStopParams = {};
    // Sent once, on 'end' or on 'error', with the stop parameters as they are then
    const sendStop = () => {
      if (stopSent || this.ended)
        return;
      stopSent = true;
      this.send(BotToVaicMessageName.playStreamStop, { ...stopParams, streamId: currentId }).catch(() => {});
    };
    // Listened to from the start, so an error is never unhandled. An errored stream emits no 'end': its stop is sent here,
    // after the start, as messages go out in the order they are sent.
    stream.on('error', (error: Error) => {
      streamEnded = true;
      this.#log('Error sending audio stream:', error);
      sendStop();
    });
    this.send(BotToVaicMessageName.playStreamStart, { mediaFormat: this.mediaFormat, streamId: currentId, ...options })
      .then(() => {
        stream.on('data', (chunk: Buffer | string) => {
          if (streamEnded || this.ended)
            return;
          this.send(BotToVaicMessageName.playStreamChunk, {
            audioChunk: chunk.toString('base64'),
            streamId: currentId
          }).catch(() => {
            streamEnded = true;
          });
        });
        // The stop parameters are read when the stream ends, so the bot may set them at any time before that
        stream.on('end', sendStop);
      })
      .catch(() => {});
    return {
      streamId: currentId,
      setStopParams(params: PlayStreamStopParams) {
        stopParams = params;
      }
    };
  }

  close(msgJson?: ProtocolMessage) {
    if (this.ended)
      return;
    this.emit('end', msgJson);
    this.websocket.close();
    this.ended = true;
    if (this.sendBackIncomingVoice) {
      clearTimeout(this.sendBackIncomingVoice);
      delete this.sendBackIncomingVoice;
    }
  }

  private async onJson(msgJson: ProtocolMessage) {
    if (msgJson.type !== VaicToBotMessageName.userStreamChunk)
      this.#log('received message:', msgJson.type);
    switch (msgJson.type) {
      case VaicToBotMessageName.sessionInitiate: {
        this.conversationId = msgJson.conversationId!;
        try {
          await this.emitAsync('conversation.start', msgJson);
          await this.send(BotToVaicMessageName.sessionAccepted, {
            mediaFormat: this.mediaFormat
          });
        } catch (error: any) {
          this.#log('Error handling conversation.start:', error);
          await this.send(BotToVaicMessageName.sessionError, {
            reason: `Error handling conversation.start: ${error.message || error}`
          });
          this.close();
        }
        break;
      }
      case VaicToBotMessageName.sessionResume:
        if (msgJson.conversationId === this.conversationId)
          await this.send(BotToVaicMessageName.sessionAccepted);
        else {
          await this.send(BotToVaicMessageName.sessionError, {
            conversationId: msgJson.conversationId,
            reason: 'conversation not found'
          });
        }
        break;
      case VaicToBotMessageName.userStreamStart:
        this.userAudio.set(msgJson.participant, new PassThrough());
        this.emit('userStream', this.userAudio.get(msgJson.participant), { message: msgJson });
        await this.send(BotToVaicMessageName.userStreamStarted, { participant: msgJson.participant });
        break;
      case VaicToBotMessageName.userStreamChunk:
        this.userAudio.get(msgJson.participant)?.write(Buffer.from(msgJson.audioChunk!, 'base64'));
        break;
      case VaicToBotMessageName.userStreamStop:
        this.#log('user stream stopped');
        this.userAudio.get(msgJson.participant)?.end();
        await this.send(BotToVaicMessageName.userStreamStopped, { participant: msgJson.participant });
        this.userAudio.delete(msgJson.participant);
        break;
      case VaicToBotMessageName.userStreamSpeechTurnEndDetected:
        this.emit('turnEndDetected', { participant: msgJson.participant, reason: msgJson.reason });
        break;
      case VaicToBotMessageName.activities:
        for (const activity of msgJson.activities!)
          this.handleActivity(activity);
        break;

      case VaicToBotMessageName.sessionEnd:
        this.close(msgJson);
        break;
      default:
        this.#log('handling unknown message:', msgJson.type);
        break;
    }
  }

  handleActivity(activity: unknown) {
    this.emit('activity', activity);
  }

  async send(type: BotToVaicMessageName, message?: Omit<ProtocolMessage, 'type'>) {
    this.#log(`sending: ${JSON.stringify(redactMessage({ type, ...message }))}`);
    if (this.ended) {
      this.#log('Attempted to send message on ended conversation:', type);
      return;
    }
    try {
      if (this.websocket.readyState !== WebSocket.OPEN)
        throw new Error('WebSocket is not open');
      await promisify(this.websocket.send.bind(this.websocket))(JSON.stringify({
        type,
        ...message
      }));
    } catch (error) {
      this.#log('Error sending message:', error);
      this.emit('error', new Error(`Error sending message: ${type}`, { cause: error }));
      throw error;
    }
  }

  sendHypothesis(text: string, participant?: string) {
    return this.send(BotToVaicMessageName.userStreamSpeechHypothesis, {
      participant,
      alternatives: [{
        text
      }]
    });
  }

  // eslint-disable-next-line max-params
  sendRecognition(text: string, confidence: number, participant?: string, options?: RecognitionOptions) {
    const { overrideTurnId, speechStartTime } = options ?? {};
    return this.send(BotToVaicMessageName.userStreamSpeechRecognition, {
      participant,
      alternatives: [{
        text,
        confidence
      }],
      ...overrideTurnId !== undefined && { overrideTurnId, activityParams: { overrideTurnId } },
      ...speechStartTime !== undefined && { speechStartTime }
    });
  }

  sendCommitted(participant?: string) {
    return this.send(BotToVaicMessageName.userStreamSpeechCommitted, { participant });
  }

  playTextMessage(text: string, params?: ActivityParams) {
    return this.sendActivity({
      type: BotActivityType.message,
      text,
      activityParams: params
    });
  }

  playUrl(url: string, params?: ActivityParams) {
    return this.sendActivity({
      type: BotActivityType.event,
      name: BotActivityEventName.playUrl,
      activityParams: { playUrlUrl: url, ...params }
    });
  }

  sendActivity(activity: BotActivity | BotActivity[]) {
    const activities = {
      activities: Array.isArray(activity) ? activity : [activity]
    };
    return this.send(BotToVaicMessageName.activities, activities);
  }
}
