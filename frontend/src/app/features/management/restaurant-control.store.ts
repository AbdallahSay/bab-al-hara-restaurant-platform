import { inject, Injectable, signal } from '@angular/core';
import { AsyncSubject, EMPTY, Observable } from 'rxjs';

import { ManagementApiService } from './management-api.service';
import { RestaurantControlDto, UpdateRestaurantControlRequest } from './management.models';

/**
 * - `saved`: the server confirmed the change; `status` holds its answer.
 * - `conflict`: someone else changed the record first; `status` was reloaded.
 * - `failed`: the change was not confirmed; `status` is unchanged.
 */
export type RestaurantControlOutcome = 'saved' | 'conflict' | 'failed';

/**
 * Single source of truth for whether the restaurant accepts orders. The
 * management shell and the status card edit the same server record, so they
 * share its state and row version here.
 *
 * `status` is only ever a server response. It is `null` while unknown and must
 * never be presented as open in that case.
 */
@Injectable({ providedIn: 'root' })
export class RestaurantControlStore {
  private readonly api = inject(ManagementApiService);

  private readonly statusState = signal<RestaurantControlDto | null>(null);
  private readonly loadingState = signal(false);
  private readonly loadFailedState = signal(false);
  private readonly updatingState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly loadFailed = this.loadFailedState.asReadonly();
  readonly updating = this.updatingState.asReadonly();

  /** Identifies the newest request, so a slower, older response is ignored. */
  private latestRequest = 0;

  /** Loads the status, or refreshes it while the known status stays visible. */
  load(): void {
    if (this.loadingState() || this.updatingState()) {
      return;
    }
    this.fetch();
  }

  /** Opens or pauses ordering, keeping the saved customer messages as they are. */
  setAcceptingOrders(acceptingOrders: boolean): Observable<RestaurantControlOutcome> {
    const status = this.statusState();
    if (!status) {
      return EMPTY;
    }
    return this.save({
      acceptingOrders,
      pauseMessageAr: status.pauseMessageAr,
      pauseMessageEn: status.pauseMessageEn,
      rowVersion: status.rowVersion,
    });
  }

  /** Runs to completion even if the calling component is destroyed meanwhile. */
  save(request: UpdateRestaurantControlRequest): Observable<RestaurantControlOutcome> {
    if (this.updatingState()) {
      return EMPTY;
    }

    const outcome = new AsyncSubject<RestaurantControlOutcome>();
    const finish = (result: RestaurantControlOutcome) => {
      this.updatingState.set(false);
      outcome.next(result);
      outcome.complete();
    };

    const requestId = ++this.latestRequest;
    this.loadingState.set(false);
    this.updatingState.set(true);

    this.api.updateRestaurantControlStatus(request).subscribe({
      next: (updated) => {
        if (requestId === this.latestRequest) {
          this.statusState.set(updated);
          finish('saved');
        }
      },
      error: (error: { status?: number }) => {
        if (requestId !== this.latestRequest) {
          return;
        }
        if (error.status === 409) {
          this.fetch(() => finish('conflict'));
        } else {
          finish('failed');
        }
      },
    });

    return outcome.asObservable();
  }

  /** Forgets everything, e.g. when the signed-in user leaves management. */
  clear(): void {
    this.latestRequest++;
    this.statusState.set(null);
    this.loadingState.set(false);
    this.loadFailedState.set(false);
    this.updatingState.set(false);
  }

  private fetch(done?: () => void): void {
    const requestId = ++this.latestRequest;
    this.loadingState.set(true);
    this.loadFailedState.set(false);

    this.api.getRestaurantControlStatus().subscribe({
      next: (status) => {
        if (requestId === this.latestRequest) {
          this.statusState.set(status);
          this.loadingState.set(false);
          done?.();
        }
      },
      error: () => {
        if (requestId === this.latestRequest) {
          this.statusState.set(null);
          this.loadFailedState.set(true);
          this.loadingState.set(false);
          done?.();
        }
      },
    });
  }
}
