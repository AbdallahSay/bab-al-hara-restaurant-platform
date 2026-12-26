import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, TitleStrategy } from '@angular/router';

import { APP_ENVIRONMENT } from './core/config/app-environment';
import { RestaurantTitleStrategy } from './core/restaurant/restaurant-title-strategy';
import { routes } from './app.routes';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    { provide: APP_ENVIRONMENT, useValue: environment },
    { provide: TitleStrategy, useClass: RestaurantTitleStrategy },
  ],
};
