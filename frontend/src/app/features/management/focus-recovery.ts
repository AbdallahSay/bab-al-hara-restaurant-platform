import { DOCUMENT } from '@angular/common';
import { afterNextRender, effect, inject, Injector, Signal, signal } from '@angular/core';

type FocusTarget = () => HTMLElement | null | undefined;

/**
 * A pressed button can disappear with the state it belonged to, which drops
 * keyboard focus to the top of the page. These helpers put it back nearby, and
 * never take it from an element the person moved to meanwhile.
 *
 * Call in an injection context; the result can be called at any time.
 */
export function injectFocusRecovery(): (target: FocusTarget) => void {
  const document = inject(DOCUMENT);
  const injector = inject(Injector);
  let given: Element | null = null;

  return (target) => {
    afterNextRender(
      () => {
        const active = document.activeElement;
        if (!active || active === document.body || active === given) {
          const element = target();
          element?.focus();
          given = element ?? null;
        }
      },
      { injector },
    );
  };
}

/** The same for a retry: call the result on press, and focus follows its outcome. */
export function injectRetryFocus(loading: Signal<boolean>, target: FocusTarget): () => void {
  const recoverFocus = injectFocusRecovery();
  const following = signal(false);

  effect(() => {
    if (!following()) {
      return;
    }
    if (!loading()) {
      following.set(false);
    }
    recoverFocus(target);
  });

  return () => following.set(true);
}
