import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';

import { APP_ENVIRONMENT } from '../config/app-environment';
import { localizedText } from '../i18n/formatters';
import { LanguageService } from '../i18n/language.service';

export interface PublicRestaurantProfile {
  readonly nameAr: string;
  readonly nameEn: string;
  readonly taglineAr: string | null;
  readonly taglineEn: string | null;
  readonly logoUrl: string | null;
  readonly primaryColor: string;
  readonly phone: string | null;
  readonly whatsApp: string | null;
  readonly addressAr: string | null;
  readonly addressEn: string | null;
  readonly workingHoursAr: string | null;
  readonly workingHoursEn: string | null;
  readonly aboutAr: string | null;
  readonly aboutEn: string | null;
  readonly receiptFooterAr: string | null;
  readonly receiptFooterEn: string | null;
  readonly taxPercent: number;
  readonly serviceChargePercent: number;
}

/**
 * Neutral placeholder identity used until the restaurant configures its own
 * profile (or when the profile request fails). The product ships brand-free:
 * no restaurant name is baked into the application.
 */
export const NEUTRAL_RESTAURANT_PROFILE: PublicRestaurantProfile = {
  nameAr: 'المطعم',
  nameEn: 'Restaurant',
  taglineAr: 'اطلب مباشرة بدون وسيط',
  taglineEn: 'Order direct, no middleman',
  logoUrl: null,
  primaryColor: '#ea580c',
  phone: null,
  whatsApp: null,
  addressAr: null,
  addressEn: null,
  workingHoursAr: null,
  workingHoursEn: null,
  aboutAr: null,
  aboutEn: null,
  receiptFooterAr: null,
  receiptFooterEn: null,
  taxPercent: 0,
  serviceChargePercent: 0,
};

@Injectable({ providedIn: 'root' })
export class RestaurantProfileService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly apiBaseUrl = inject(APP_ENVIRONMENT).apiBaseUrl;
  private readonly language = inject(LanguageService);

  private loadRequested = false;

  readonly profile = signal<PublicRestaurantProfile>(NEUTRAL_RESTAURANT_PROFILE);

  readonly name = computed(() =>
    localizedText(this.language.current(), this.profile().nameAr, this.profile().nameEn),
  );

  readonly tagline = computed(() => {
    const profile = this.profile();
    const localized = localizedText(
      this.language.current(),
      profile.taglineAr ?? '',
      profile.taglineEn ?? '',
    );
    return (
      localized ||
      localizedText(
        this.language.current(),
        NEUTRAL_RESTAURANT_PROFILE.taglineAr ?? '',
        NEUTRAL_RESTAURANT_PROFILE.taglineEn ?? '',
      )
    );
  });

  readonly logoUrl = computed(() => this.profile().logoUrl);

  readonly brandInitial = computed(() => {
    const name = this.profile().nameAr.trim();
    return name.length > 0 ? name.charAt(0) : 'م';
  });

  readonly phone = computed(() => this.profile().phone);
  readonly whatsApp = computed(() => this.profile().whatsApp);

  readonly address = computed(() => {
    const profile = this.profile();
    return localizedText(this.language.current(), profile.addressAr ?? '', profile.addressEn ?? '');
  });

  readonly workingHours = computed(() => {
    const profile = this.profile();
    return localizedText(
      this.language.current(),
      profile.workingHoursAr ?? '',
      profile.workingHoursEn ?? '',
    );
  });

  readonly about = computed(() => {
    const profile = this.profile();
    return localizedText(this.language.current(), profile.aboutAr ?? '', profile.aboutEn ?? '');
  });

  readonly receiptFooter = computed(() => {
    const profile = this.profile();
    return localizedText(
      this.language.current(),
      profile.receiptFooterAr ?? '',
      profile.receiptFooterEn ?? '',
    );
  });

  /** Loads the public profile once; safe to call from any component. */
  ensureLoaded(): void {
    if (this.loadRequested) {
      return;
    }
    this.loadRequested = true;
    this.fetch();
  }

  /** Replaces the shared profile (e.g. after management saves settings). */
  applyProfile(profile: PublicRestaurantProfile): void {
    this.loadRequested = true;
    this.profile.set(profile);
    this.applyPrimaryColor(profile.primaryColor);
  }

  private fetch(): void {
    this.http.get<PublicRestaurantProfile>(`${this.apiBaseUrl}/restaurant/profile`).subscribe({
      next: (profile) => {
        this.profile.set(profile);
        this.applyPrimaryColor(profile.primaryColor);
      },
      error: () => {
        // Keep the neutral placeholder identity; the site stays usable.
      },
    });
  }

  private applyPrimaryColor(hex: string): void {
    const shades = computePrimaryShades(hex);
    if (!shades) {
      return;
    }
    const style = this.document.documentElement.style;
    style.setProperty('--color-primary', shades.base);
    style.setProperty('--color-primary-hover', shades.hover);
    style.setProperty('--color-primary-soft', shades.soft);
  }
}

export interface PrimaryShades {
  readonly base: string;
  readonly hover: string;
  readonly soft: string;
}

/** Derives hover (darker) and soft (tinted) variants of a #RRGGBB color. */
export function computePrimaryShades(hex: string): PrimaryShades | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match?.[1]) {
    return null;
  }

  const value = match[1];
  const r = parseInt(value.substring(0, 2), 16);
  const g = parseInt(value.substring(2, 4), 16);
  const b = parseInt(value.substring(4, 6), 16);

  const toHex = (channel: number) =>
    Math.max(0, Math.min(255, Math.round(channel)))
      .toString(16)
      .padStart(2, '0');

  const mix = (channel: number, target: number, ratio: number) =>
    channel + (target - channel) * ratio;

  return {
    base: `#${value.toLowerCase()}`,
    hover: `#${toHex(mix(r, 0, 0.18))}${toHex(mix(g, 0, 0.18))}${toHex(mix(b, 0, 0.18))}`,
    soft: `#${toHex(mix(r, 255, 0.9))}${toHex(mix(g, 255, 0.9))}${toHex(mix(b, 255, 0.9))}`,
  };
}
