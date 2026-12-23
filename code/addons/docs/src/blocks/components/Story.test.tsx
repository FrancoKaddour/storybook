// @vitest-environment happy-dom
// @vitest-environment-options { "settings": { "disableIframePageLoading": true } }
import { act, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GLOBALS_UPDATED } from 'storybook/internal/core-events';
import type { DocsContextProps, PreparedStory } from 'storybook/internal/types';

import { DocsContext } from '../blocks/DocsContext';
import { Story } from './Story';

const story = { id: 'button--primary', name: 'Primary' } as PreparedStory;

const otherStory = { id: 'button--secondary', name: 'Secondary' } as PreparedStory;

const createMockContext = (
  handlers: Record<string, ((...args: any[]) => void)[]>,
  storyContext = { initialGlobals: { theme: 'light' }, globals: { theme: 'dark' } }
) =>
  ({
    storyById: vi.fn((id: string) => (id === otherStory.id ? otherStory : story)),
    getStoryContext: vi.fn(() => storyContext),
    channel: {
      on: vi.fn((event: string, cb: (...args: any[]) => void) => {
        (handlers[event] ??= []).push(cb);
      }),
      off: vi.fn(),
    },
  }) as unknown as DocsContextProps;

const getIframeSrc = (container: HTMLElement) =>
  container.querySelector('iframe')?.getAttribute('src');

describe('Story', () => {
  afterEach(() => vi.clearAllMocks());

  describe('inline: false', () => {
    it('carries the active globals in the iframe src', () => {
      const { container } = render(
        <DocsContext.Provider value={createMockContext({})}>
          <Story story={story} inline={false} primary={false} height="100px" />
        </DocsContext.Provider>
      );
      expect(getIframeSrc(container)).toBe(
        'iframe.html?viewMode=story&globals=theme%3Adark&id=button--primary'
      );
    });

    it('reloads the iframe when the user changes a global', () => {
      const handlers: Record<string, ((...args: any[]) => void)[]> = {};
      const storyContext = { initialGlobals: { theme: 'light' }, globals: { theme: 'dark' } };
      const { container } = render(
        <DocsContext.Provider value={createMockContext(handlers, storyContext)}>
          <Story story={story} inline={false} primary={false} height="100px" />
        </DocsContext.Provider>
      );
      expect(getIframeSrc(container)).toContain('globals=theme%3Adark');

      storyContext.globals = { theme: 'light' };
      act(() => {
        handlers[GLOBALS_UPDATED].forEach((handler) => handler(storyContext));
      });
      expect(getIframeSrc(container)).toBe('iframe.html?viewMode=story&id=button--primary');
    });

    it('does not reload the iframes when a nested story iframe emits its own globals', () => {
      const handlers: Record<string, ((...args: any[]) => void)[]> = {};
      const { container } = render(
        <DocsContext.Provider value={createMockContext(handlers)}>
          <Story story={story} inline={false} primary={false} height="100px" />
          <Story story={otherStory} inline={false} primary={false} height="100px" />
        </DocsContext.Provider>
      );
      const iframesBefore = Array.from(container.querySelectorAll('iframe'));
      const srcsBefore = iframesBefore.map((iframe) => iframe.getAttribute('src'));
      expect(srcsBefore).toEqual([
        'iframe.html?viewMode=story&globals=theme%3Adark&id=button--primary',
        'iframe.html?viewMode=story&globals=theme%3Adark&id=button--secondary',
      ]);

      // The iframe of `otherStory` renders with a story-level global and reports it to the docs page
      act(() => {
        handlers[GLOBALS_UPDATED].forEach((handler) =>
          handler({
            initialGlobals: { theme: 'light' },
            userGlobals: { theme: 'dark' },
            storyGlobals: { theme: 'blue' },
            globals: { theme: 'blue' },
          })
        );
      });

      const iframesAfter = Array.from(container.querySelectorAll('iframe'));
      expect(iframesAfter.map((iframe) => iframe.getAttribute('src'))).toEqual(srcsBefore);
      expect(iframesAfter[0]).toBe(iframesBefore[0]);
      expect(iframesAfter[1]).toBe(iframesBefore[1]);
    });

    it('omits globals when rendered outside a docs context', () => {
      const { container } = render(
        <Story story={story} inline={false} primary={false} height="100px" />
      );
      expect(getIframeSrc(container)).toBe('iframe.html?viewMode=story&id=button--primary');
    });
  });
});
