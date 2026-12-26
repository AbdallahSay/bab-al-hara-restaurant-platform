import { inject, Injectable } from '@angular/core';
import { DefaultTitleStrategy, RouterStateSnapshot } from '@angular/router';

import { RestaurantProfileService } from './restaurant-profile.service';

/**
 * Appends the configured restaurant name to every page title. Route titles
 * stay brand-free; the running installation shows its own restaurant name.
 */
@Injectable()
export class RestaurantTitleStrategy extends DefaultTitleStrategy {
  private readonly profile = inject(RestaurantProfileService);

  override buildTitle(snapshot: RouterStateSnapshot): string | undefined {
    this.profile.ensureLoaded();
    const routeTitle = this.getResolvedTitleForRoute(snapshot.root);
    const restaurantName = this.profile.name();
    return routeTitle ? `${routeTitle} | ${restaurantName}` : restaurantName;
  }
}
