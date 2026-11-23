export type UserRole = 'admin' | 'user';

export interface UserAccount {
  id: string;
  username: string;
  fullName?: string;
  email?: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
  status: 'active' | 'suspended';
}

export interface UserSession {
  userId: string;
  username: string;
  fullName?: string;
  email?: string;
  role: UserRole;
  loginAt: number;
  expiresAt: number;
}

export type LockStatus = 'LOCKED' | 'UNLOCKED';
export type PhysicalSensorStatus = 'OPEN' | 'CLOSED';

export interface DoorState {
  id: string;
  status: LockStatus;
  doorSensor: PhysicalSensorStatus;
  lastAction: 'LOCK' | 'UNLOCK';
  lastActionBy: string;
  lastActionRole: 'admin' | 'user' | 'system' | 'esp32';
  updatedAt: string;
  mqttTopic: string;
}

export type ActivityAction =
  | 'UNLOCK_DOOR'
  | 'LOCK_DOOR'
  | 'LOGIN'
  | 'LOGOUT'
  | 'CREATE_ACCOUNT'
  | 'UPDATE_PASSWORD'
  | 'DELETE_ACCOUNT'
  | 'MQTT_COMMAND_SENT'
  | 'ESP32_SYNC';

export interface ActivityLog {
  id: string;
  action: ActivityAction;
  actorId: string;
  actorName: string;
  actorRole: 'admin' | 'user' | 'system' | 'esp32';
  targetUser?: string;
  details: string;
  timestamp: string;
  expiresAt?: string;
  expiresAtMs?: number;
}

export interface MqttConfig {
  brokerUrl: string;
  port: number;
  clientId: string;
  commandTopic: string;
  stateTopic: string;
  connected: boolean;
}
