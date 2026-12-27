import { inject, Injectable, signal } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { Subject } from 'rxjs';

import { APP_ENVIRONMENT } from '../../core/config/app-environment';
import { createOperationalRetryPolicy } from '../../core/realtime/realtime-retry-policy';

export type OperationsRealtimeStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface OperationsOrderStatusChangedEvent {
  readonly publicCode: string;
  readonly previousStatus: string;
  readonly newStatus: string;
  readonly changedAtUtc: string;
  readonly rowVersion?: string | null;
}

export interface OperationsDriverAssignedEvent {
  readonly publicCode: string;
  readonly driverId: string;
  readonly driverName: string;
  readonly assignedAtUtc: string;
  readonly rowVersion?: string | null;
}

/** Wait after the first failed start, and after each later one. */
const FIRST_RETRY_MS = 5_000;
const RETRY_MS = 30_000;

@Injectable({ providedIn: 'root' })
export class OperationsRealtimeService {
  private readonly operationsUpdated = new Subject<void>();
  private readonly orderCreated = new Subject<string>();
  private readonly orderStatusChanged = new Subject<OperationsOrderStatusChangedEvent>();
  private readonly driverAssigned = new Subject<OperationsDriverAssignedEvent>();
  private readonly reconnected = new Subject<void>();
  private readonly connection: HubConnection;
  private starting: Promise<void> | null = null;
  private stopping: Promise<void> | null = null;
  /** Changes with every stop, so that a start from before it has no effect. */
  private session = 0;
  private failures = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;

  readonly status = signal<OperationsRealtimeStatus>('disconnected');
  readonly operationsUpdated$ = this.operationsUpdated.asObservable();
  readonly orderCreated$ = this.orderCreated.asObservable();
  readonly orderStatusChanged$ = this.orderStatusChanged.asObservable();
  readonly driverAssigned$ = this.driverAssigned.asObservable();
  readonly reconnected$ = this.reconnected.asObservable();

  constructor() {
    const environment = inject(APP_ENVIRONMENT);
    this.connection = new HubConnectionBuilder()
      .withUrl(environment.operationsHubUrl, { withCredentials: true })
      .withAutomaticReconnect(createOperationalRetryPolicy())
      .configureLogging(LogLevel.Warning)
      .build();

    this.connection.on('OperationsUpdated', () => this.operationsUpdated.next());
    this.connection.on('OrderCreated', (publicCode: string) => this.orderCreated.next(publicCode));
    this.connection.on('OrderStatusChanged', (event: OperationsOrderStatusChangedEvent) =>
      this.orderStatusChanged.next(event),
    );
    this.connection.on('DriverAssigned', (event: OperationsDriverAssignedEvent) =>
      this.driverAssigned.next(event),
    );

    this.connection.onreconnecting(() => this.status.set('reconnecting'));
    this.connection.onreconnected(() => {
      this.status.set('connected');
      this.reconnected.next();
    });
    this.connection.onclose(() => this.status.set('disconnected'));
  }

  /**
   * Connects, and keeps trying until stop() when the first connection fails.
   * Never rejects: `status` says how it stands.
   */
  start(): Promise<void> {
    if (this.starting) {
      return this.starting;
    }
    const starting = this.connect(this.session).finally(() => {
      // A stop and a new start may have come in between.
      if (this.starting === starting) {
        this.starting = null;
      }
    });
    this.starting = starting;
    return starting;
  }

  async stop(): Promise<void> {
    this.session++;
    this.starting = null;
    clearTimeout(this.retryTimer);
    this.failures = 0;
    this.status.set('disconnected');
    if (this.connection.state !== HubConnectionState.Disconnected) {
      this.stopping = this.connection.stop().catch(() => undefined);
      await this.stopping;
    }
  }

  private async connect(session: number): Promise<void> {
    clearTimeout(this.retryTimer);
    if (this.stopping) {
      await this.stopping;
    }
    if (session !== this.session || this.connection.state !== HubConnectionState.Disconnected) {
      return;
    }

    // One steady message while it keeps trying, so it is not read out each time.
    this.status.set(this.failures > 0 ? 'reconnecting' : 'connecting');
    try {
      await this.connection.start();
    } catch (error: unknown) {
      if (session === this.session) {
        this.handleFailedStart(error);
      }
      return;
    }
    if (session !== this.session) {
      return;
    }

    this.status.set('connected');
    if (this.failures > 0) {
      this.failures = 0;
      this.reconnected.next();
    }
  }

  private handleFailedStart(error: unknown): void {
    if (isRefused(error)) {
      this.status.set('disconnected');
      return;
    }
    this.status.set('reconnecting');
    const delay = this.failures === 0 ? FIRST_RETRY_MS : RETRY_MS;
    this.failures++;
    this.retryTimer = setTimeout(() => void this.start(), delay);
  }
}

/**
 * Signed out or not allowed: trying again cannot help. SignalR reports a failed
 * negotiation only as text.
 */
function isRefused(error: unknown): boolean {
  return error instanceof Error && /Status code '40[13]'/.test(error.message);
}
