export enum BotActivityType {
  message = 'message',
  event = 'event',
}

export enum BotActivityEventName {
  hangup = 'hangup',
  transfer = 'transfer',
  config = 'config',
  playUrl = 'playUrl',
  start = 'start',
  startRecognition = 'startRecognition',
  stopRecognition = 'stopRecognition',
  sendMetaData = 'sendMetaData',
  startCallRecording = 'startCallRecording',
  stopCallRecording = 'stopCallRecording',
  pauseCallRecording = 'pauseCallRecording',
  resumeCallRecording = 'resumeCallRecording',
  speakerVerificationCreateSpeaker = 'speakerVerificationCreateSpeaker',
  speakerVerificationGetSpeakerStatus = 'speakerVerificationGetSpeakerStatus',
  speakerVerificationDeleteSpeaker = 'speakerVerificationDeleteSpeaker',
  speakerVerificationEnroll = 'speakerVerificationEnroll',
  speakerVerificationVerify = 'speakerVerificationVerify',
  abortPrompts = 'abortPrompts',
  expectAnotherBotMessage = 'expectAnotherBotMessage',
  sendDtmf = 'sendDtmf',
}
export interface ActivityParams {
  /** Ties the activity's transcript line to this turn, instead of the current one. */
  overrideTurnId?: string;
  [key: string]: unknown;
}

export interface BaseActivity {
  activityParams?: ActivityParams;
  sessionParams?: Record<string, unknown>;
  parameters?: Record<string, unknown>;
  value?: unknown;
  delay?: number;
  id?: string;
  timestamp?: string;
}

export interface BotActivityParticipant {
  participant: string;
  uriUser: string;
  uriHost: string;
  displayName: string;
}

export interface MessageActivity extends BaseActivity {
  type: BotActivityType.message;
  text: string;
}

export interface EventActivity extends BaseActivity {
  type: BotActivityType.event;
  name: BotActivityEventName;
}

export type BotActivity = MessageActivity | EventActivity;

export enum VaicToBotMessageName {
  sessionInitiate = 'session.initiate',
  sessionResume = 'session.resume',
  sessionEnd = 'session.end',
  activities = 'activities',
  userStreamStart = 'userStream.start',
  userStreamChunk = 'userStream.chunk',
  userStreamStop = 'userStream.stop',
  userStreamSpeechTurnEndDetected = 'userStream.speech.turnEndDetected',
}

export enum BotToVaicMessageName {
  sessionAccepted = 'session.accepted',
  sessionError = 'session.error',
  activities = 'activities',
  userStreamStarted = 'userStream.started',
  userStreamStopped = 'userStream.stopped',
  userStreamSpeechHypothesis = 'userStream.speech.hypothesis',
  userStreamSpeechRecognition = 'userStream.speech.recognition',
  userStreamSpeechStarted = 'userStream.speech.started',
  userStreamSpeechStopped = 'userStream.speech.stopped',
  userStreamSpeechCommitted = 'userStream.speech.committed',
  playStreamStart = 'playStream.start',
  playStreamChunk = 'playStream.chunk',
  playStreamStop = 'playStream.stop',
}

export enum MediaFormat {
  RAW_LINEAR_16 = 'raw/lpcm16',
  RAW_LINEAR_16_24 = 'raw/lpcm16_24',
}

export interface PlayAudioOptions {
  altText?: string;
  activityParams?: ActivityParams;
  mediaFormat?: MediaFormat;
  targetPlayer?: string;
}

export interface PlayStreamStopParams {
  altText?: string;
  overrideTurnId?: string;
}

export interface PlayStreamHandle {
  readonly streamId: string;
  /** Parameters for the playStream.stop sent when the stream ends. */
  setStopParams(params: PlayStreamStopParams): void;
}

export interface RecognitionOptions {
  overrideTurnId?: string;
  /** When the speech started, as an ISO time in UTC, e.g. `2026-12-23T15:56:13.277Z`. */
  speechStartTime?: string;
}

export interface TurnEndDetectedEvent {
  participant?: string;
  /** Why VAIC ended the turn, e.g. `hypothesisTimeout`. */
  reason?: string;
}

export interface ProtocolMessage extends PlayAudioOptions {
  type: VaicToBotMessageName | BotToVaicMessageName;
  conversationId?: string;
  expectAudioMessages?: boolean;
  supportedMediaFormats?: string[];
  caller?: string;
  participant?: string;
  activities?: BotActivity[];
  audioChunk?: string;
  reason?: string;
  [key: string]: unknown;
}
