import { TestBed } from '@angular/core/testing';
import { HubConnection, HubConnectionState } from '@microsoft/signalr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_ENVIRONMENT } from '../../core/config/app-environment';
import { OperationsRealtimeService } from './operations-realtime.service';

describe('OperationsRealtimeService', () => {
  let service: OperationsRealtimeService;
  let state: HubConnectionState;
  /** One entry for each start of the connection, settled by the test. */
  let starts: { succeed(): Promise<void>; fail(message?: string): Promise<void> }[];
  let reloads: number;

  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    state = HubConnectionState.Disconnected;
    starts = [];
    reloads = 0;

    vi.spyOn(HubConnection.prototype, 'state', 'get').mockImplementation(() => state);
    let abort: (() => void) | null = null;
    vi.spyOn(HubConnection.prototype, 'start').mockImplementation(() => {
      if (state !== HubConnectionState.Disconnected) {
        return Promise.reject(new Error('Cannot start a HubConnection that is not Disconnected.'));
      }
      state = HubConnectionState.Connecting;
      return new Promise<void>((resolve, reject) => {
        const finish = (next: HubConnectionState, settlePromise: () => void) => {
          state = next;
          abort = null;
          settlePromise();
          return settle();
        };
        const fail = (message = 'Failed to fetch') =>
          finish(HubConnectionState.Disconnected, () => reject(new Error(message)));
        abort = () => void fail('The connection was stopped');
        starts.push({
          succeed: () => finish(HubConnectionState.Connected, resolve),
          fail,
        });
      });
    });
    vi.spyOn(HubConnection.prototype, 'stop').mockImplementation(async () => {
      state = HubConnectionState.Disconnecting;
      await Promise.resolve();
      abort?.();
      state = HubConnectionState.Disconnected;
    });

    TestBed.configureTestingModule({
      providers: [
        {
          provide: APP_ENVIRONMENT,
          useValue: {
            production: false,
            apiBaseUrl: '/api',
            kitchenHubUrl: 'http://localhost/hubs/kitchen',
            cashierHubUrl: 'http://localhost/hubs/cashier',
            driverHubUrl: 'http://localhost/hubs/driver',
            operationsHubUrl: 'http://localhost/hubs/operations',
          },
        },
      ],
    });
    service = TestBed.inject(OperationsRealtimeService);
    service.reconnected$.subscribe(() => reloads++);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts disconnected before connection is requested', () => {
    expect(service.status()).toBe('disconnected');
    expect(service.operationsUpdated$).toBeDefined();
    expect(service.orderCreated$).toBeDefined();
    expect(service.orderStatusChanged$).toBeDefined();
    expect(service.driverAssigned$).toBeDefined();
    expect(service.reconnected$).toBeDefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('connects at the first try without asking for a reload', async () => {
    void service.start();
    expect(service.status()).toBe('connecting');
    await starts[0]!.succeed();
    expect(service.status()).toBe('connected');
    expect(reloads).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('tries again after 5 s, then every 30 s, and asks for a reload when it works', async () => {
    const started = service.start();
    await starts[0]!.fail();
    await expect(started).resolves.toBeUndefined();
    expect(service.status()).toBe('reconnecting');

    await vi.advanceTimersByTimeAsync(4_999);
    expect(starts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(starts).toHaveLength(2);
    expect(service.status()).toBe('reconnecting');

    await starts[1]!.fail();
    await vi.advanceTimersByTimeAsync(29_999);
    expect(starts).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await starts[2]!.fail();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(starts).toHaveLength(4);
    expect(reloads).toBe(0);

    await starts[3]!.succeed();
    expect(service.status()).toBe('connected');
    expect(reloads).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up the wait when it is stopped', async () => {
    void service.start();
    await starts[0]!.fail();
    await service.stop();
    expect(service.status()).toBe('disconnected');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(starts).toHaveLength(1);
  });

  it('does not try again when it is stopped during a start', async () => {
    void service.start();
    await service.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(starts).toHaveLength(1);
    expect(service.status()).toBe('disconnected');
    expect(reloads).toBe(0);
  });

  it('connects when the page is opened again before the old connection has stopped', async () => {
    void service.start();
    void service.stop();
    void service.start();
    await settle();
    void service.start();
    await settle();
    expect(starts).toHaveLength(2);
    await starts[1]!.succeed();
    expect(service.status()).toBe('connected');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never runs two starts or two waits', async () => {
    void service.start();
    void service.start();
    expect(starts).toHaveLength(1);
    await starts[0]!.fail();
    expect(vi.getTimerCount()).toBe(1);

    void service.start();
    expect(starts).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
    await starts[1]!.succeed();
    void service.start();
    expect(starts).toHaveLength(2);
  });

  it.each([401, 403])('does not try again when the server refuses with %i', async (code) => {
    void service.start();
    await starts[0]!.fail(
      `Failed to complete negotiation with the server: Error: : Status code '${code}'`,
    );
    expect(service.status()).toBe('disconnected');
    expect(vi.getTimerCount()).toBe(0);
  });
});
