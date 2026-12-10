import Dexie, { type EntityTable } from 'dexie';

export type HandSide = 'right' | 'left';
export type Device = 'mouse' | 'trackpad' | 'touch';
export type TestType = 'fitts' | 'tap' | 'hold' | 'mirror';

export interface MotorRunRecord {
  id?: number;
  createdAt: number;
  /** Runs from one baseline set share a sessionId. */
  sessionId: string;
  hand: HandSide;
  device: Device | 'camera';
  testType: TestType;
  score: number;
  painLevel: number;
  rawMetrics: Record<string, unknown>;
}

export interface PainLogRecord {
  id?: number;
  createdAt: number;
  hand: HandSide;
  painLevel: number;
  regions: string[];
  symptoms: string[];
  triggers: string[];
  note?: string;
  /** Brief survey answers, 0–4 per question id (see checkinSurvey.ts). */
  survey?: Record<string, number>;
}

class HealthyHandsDatabase extends Dexie {
  motorRuns!: EntityTable<MotorRunRecord, 'id'>;
  painLogs!: EntityTable<PainLogRecord, 'id'>;

  constructor() {
    super('HealthyHands');
    this.version(1).stores({
      motorRuns: '++id, createdAt, hand, testType, sessionId',
      painLogs: '++id, createdAt, hand',
    });
  }
}

export const db = new HealthyHandsDatabase();

export const newSessionId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;