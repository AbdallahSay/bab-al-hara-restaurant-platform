import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { RestaurantProfileService } from './core/restaurant/restaurant-profile.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly profile = inject(RestaurantProfileService);

  constructor() {
    // Load the restaurant's configured identity (name, logo, primary color)
    // once for the whole application; components read it from the service.
    this.profile.ensureLoaded();
  }
}
