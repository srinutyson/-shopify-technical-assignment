
/**
 * Multipurpose Listing Carousel
 *
 * Features:
 * - Independent carousel instances.
 * - Previous and next navigation.
 * - Smooth scrolling.
 * - Correct disabled states.
 * - Keyboard navigation.
 * - Responsive recalculation.
 * - Shopify Theme Editor lifecycle support.
 */

(() => {
  'use strict';

  const SECTION_SELECTOR = '[data-mpl-section]';
  const TRACK_SELECTOR = '[data-mpl-track]';

  const instances = new WeakMap();

  /**
   * Check whether reduced motion is preferred.
   */
  function prefersReducedMotion() {
    return window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
  }

  /**
   * Find carousel elements within a section.
   */
  function initializeSection(section) {
    if (!section || !section.matches(SECTION_SELECTOR)) {
      return;
    }

    // Prevent duplicate event listeners.
    destroySection(section);

    const track = section.querySelector(TRACK_SELECTOR);
    const previousButton = section.querySelector('[data-mpl-prev]');
    const nextButton = section.querySelector('[data-mpl-next]');

    // A static grid does not need carousel functionality.
    if (!track) {
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    let animationFrame = null;
    let resizeObserver = null;

    /**
     * Calculate the current scroll position and
     * update navigation button states.
     */
    function updateNavigation() {
      const maxScroll = Math.max(
        0,
        track.scrollWidth - track.clientWidth
      );

      const currentScroll = Math.max(0, track.scrollLeft);

      const canScroll = maxScroll > 1;

      if (previousButton) {
        previousButton.disabled =
          !canScroll || currentScroll <= 1;
      }

      if (nextButton) {
        nextButton.disabled =
          !canScroll || currentScroll >= maxScroll - 1;
      }
    }

    /**
     * Schedule updates efficiently during scrolling.
     */
    function scheduleUpdate() {
      if (animationFrame !== null) {
        return;
      }

      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = null;
        updateNavigation();
      });
    }

    /**
     * Calculate one-card scroll distance.
     */
    function getScrollDistance() {
      const firstCard = track.firstElementChild;

      if (!firstCard) {
        return track.clientWidth * 0.8;
      }

      const cardWidth = firstCard.getBoundingClientRect().width;

      const styles = window.getComputedStyle(track);
      const gap = parseFloat(styles.columnGap) || 0;

      return cardWidth + gap;
    }

    /**
     * Scroll the track in the requested direction.
     */
    function scrollTrack(direction) {
      const distance = getScrollDistance();

      track.scrollBy({
        left: direction * distance,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
      });
    }

    /**
     * Previous and next controls.
     */
    if (previousButton) {
      previousButton.addEventListener(
        'click',
        () => scrollTrack(-1),
        { signal }
      );
    }

    if (nextButton) {
      nextButton.addEventListener(
        'click',
        () => scrollTrack(1),
        { signal }
      );
    }

    /**
     * Track scrolling.
     */
    track.addEventListener(
      'scroll',
      scheduleUpdate,
      { passive: true, signal }
    );

    /**
     * Keyboard navigation.
     *
     * Native anchor and button keyboard behaviour remains intact.
     */
    track.addEventListener(
      'keydown',
      (event) => {
        if (event.target !== track) {
          return;
        }

        if (event.key === 'ArrowRight') {
          event.preventDefault();
          scrollTrack(1);
        }

        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          scrollTrack(-1);
        }

        if (event.key === 'Home') {
          event.preventDefault();

          track.scrollTo({
            left: 0,
            behavior: prefersReducedMotion() ? 'auto' : 'smooth'
          });
        }

        if (event.key === 'End') {
          event.preventDefault();

          track.scrollTo({
            left: track.scrollWidth,
            behavior: prefersReducedMotion() ? 'auto' : 'smooth'
          });
        }
      },
      { signal }
    );

    /**
     * Recalculate navigation when the track changes size.
     */
    if ('ResizeObserver' in window) {
      resizeObserver = new ResizeObserver(scheduleUpdate);
      resizeObserver.observe(track);

      Array.from(track.children).forEach((card) => {
        resizeObserver.observe(card);
      });
    } else {
      window.addEventListener('resize', scheduleUpdate, {
        passive: true,
        signal
      });
    }

    /**
     * Store cleanup logic for this section.
     */
    instances.set(section, () => {
      controller.abort();

      if (resizeObserver) {
        resizeObserver.disconnect();
      }

      if (animationFrame !== null) {
        window.cancelAnimationFrame(animationFrame);
      }
    });

    // Set initial button states.
    updateNavigation();
  }

  /**
   * Remove listeners and observers from a section.
   */
  function destroySection(section) {
    const cleanup = instances.get(section);

    if (cleanup) {
      cleanup();
      instances.delete(section);
    }
  }

  /**
   * Initialize sections inside a root element.
   */
  function initializeSections(root = document) {
    if (root.matches && root.matches(SECTION_SELECTOR)) {
      initializeSection(root);
      return;
    }

    root.querySelectorAll(SECTION_SELECTOR).forEach(
      initializeSection
    );
  }

  /**
   * Destroy sections inside a root element.
   */
  function destroySections(root) {
    if (root.matches && root.matches(SECTION_SELECTOR)) {
      destroySection(root);
      return;
    }

    root.querySelectorAll(SECTION_SELECTOR).forEach(
      destroySection
    );
  }

  /**
   * Initial page load.
   */
  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => initializeSections(),
      { once: true }
    );
  } else {
    initializeSections();
  }

  /**
   * Shopify Theme Editor support.
   *
   * Sections can be added, removed or re-rendered
   * without reloading the entire page.
   */
  document.addEventListener('shopify:section:load', (event) => {
    initializeSections(event.target);
  });

  document.addEventListener('shopify:section:unload', (event) => {
    destroySections(event.target);
  });

})();
