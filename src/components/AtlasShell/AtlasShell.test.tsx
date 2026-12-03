import { fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { STARTER_CONTEXT, STARTER_KNOWLEDGE } from '../../data/starterAtlas';
import { type KnowledgeId } from '../../engine/atlas';
import { AtlasShell } from './AtlasShell';
import type { AtlasNavigation } from '../AtlasScene';

const navigation = vi.hoisted(() => ({ focus: vi.fn(), reset: vi.fn() }));

vi.mock('../AtlasNavigator', () => ({
  AtlasNavigator: ({
    onSelect,
    onFailure,
    onReady,
  }: {
    onSelect: (id: KnowledgeId) => void;
    onFailure: (error: Error) => void;
    onReady: (navigation: AtlasNavigation | null, scene: null) => void;
  }) => {
    useEffect(() => {
      onReady(navigation as unknown as AtlasNavigation, null);
    }, [onReady]);
    return (
      <div>
        <button onClick={() => onSelect('world' as KnowledgeId)}>
          Pick world
        </button>
        <button onClick={() => onFailure(new Error('lost'))}>
          Lose graphics
        </button>
      </div>
    );
  },
}));

describe('AtlasShell', () => {
  it('offers disclosed local sources and keeps acquired survey content inspectable after departure', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    const local = screen.getByRole('region', { name: 'Local information' });
    expect(within(local).getByText(/station sign points/)).toBeInTheDocument();
    expect(within(local).getByText('Quay station sign')).toBeInTheDocument();
    expect(screen.queryByText(/temperate world/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Veil')).not.toBeInTheDocument();
    const consult = within(local).getByRole('button', {
      name: 'Consult Quay survey terminal',
    });
    consult.focus();
    fireEvent.click(consult);
    expect(
      within(local).getByRole('button', {
        name: 'Consulted Quay survey terminal',
      }),
    ).toBeDisabled();
    fireEvent.click(screen.getByText('Pick world'));
    const inspector = screen.getByRole('region', { name: 'Haven' });
    expect(
      within(inspector).getAllByText(/terminal survey describes Haven/).length,
    ).toBeGreaterThan(0);
    expect(
      within(inspector).getAllByText(/Quay survey terminal/).length,
    ).toBeGreaterThan(0);
    fireEvent.click(
      within(inspector).getByRole('button', {
        name: 'Set as declared location',
      }),
    );
    expect(
      within(local).queryByRole('button', { name: /survey terminal/i }),
    ).not.toBeInTheDocument();
    expect(
      within(inspector).getAllByText(/terminal survey describes Haven/).length,
    ).toBeGreaterThan(0);
  });
  it('does not expose a source offer until its source is known or at another location', () => {
    const context = {
      ...STARTER_CONTEXT,
      disclosures: (STARTER_CONTEXT.disclosures ?? []).filter(
        (item) => item.mode === 'consultation',
      ),
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    expect(
      screen.queryByRole('button', { name: /survey terminal/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/temperate world/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Veil')).not.toBeInTheDocument();
  });
  it('does not change the local preview for undisclosed offers or their contents', () => {
    const { rerender } = render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    const local = screen.getByRole('region', { name: 'Local information' });
    const preview = local.textContent;
    const hidden = {
      id: 'hidden-offer',
      revision: '1',
      location: STARTER_CONTEXT.initialLocation,
      mode: 'consultation' as const,
      source: 'hidden-source',
      change: {
        sources: [{ id: 'hidden-source', description: 'Secret archive' }],
        observations: [
          {
            id: 'hidden-report',
            source: 'hidden-source',
            description: 'Veil is nearby',
          },
        ],
      },
    };
    rerender(
      <AtlasShell
        knowledge={STARTER_KNOWLEDGE}
        context={{
          ...STARTER_CONTEXT,
          disclosures: [...(STARTER_CONTEXT.disclosures ?? []), hidden],
        }}
      />,
    );
    expect(local.textContent).toBe(preview);
    expect(
      screen.queryByText(/Secret archive|Veil is nearby/),
    ).not.toBeInTheDocument();
  });
  it('provides access to legal notices from the atlas', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    expect(
      screen.getByRole('link', { name: 'Legal & attribution' }),
    ).toHaveAttribute('href', '/legal.html');
  });
  it('shares selection, exposes unplaced details and follows relationships without changing location', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    expect(screen.getByText(/10, 0, 0/)).toHaveTextContent('approximate');
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    expect(screen.getByRole('heading', { name: 'Lantern' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    const inspector = screen.getByRole('region', { name: 'Lantern' });
    fireEvent.click(within(inspector).getByRole('button', { name: 'Haven' }));
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });
  it('keeps selection and search usable after graphics failure', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    fireEvent.click(screen.getByText('Lose graphics'));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Graphics unavailable',
    );
    expect(screen.getByRole('heading', { name: 'Haven' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search the index'), {
      target: { value: 'Drift' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Drift' }));
    expect(screen.getByRole('heading', { name: 'Drift' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
  });
  it('declares selected and unlisted places and returns to the local context', () => {
    render(
      <AtlasShell knowledge={STARTER_KNOWLEDGE} context={STARTER_CONTEXT} />,
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Quay');
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Haven');
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Haven');
    fireEvent.click(
      screen.getByRole('button', { name: 'Return to declared location' }),
    );
    expect(screen.getByRole('heading', { name: 'Haven' })).toHaveFocus();
    fireEvent.change(screen.getByLabelText('Declare an unlisted place'), {
      target: { value: 'Veil' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Declare new place' }));
    expect(screen.getByText(/Declared location:/)).toHaveTextContent('Veil');
    expect(screen.getByRole('heading', { name: 'Veil' })).toHaveFocus();
    expect(screen.getByText('Position unknown')).toBeInTheDocument();
    expect(screen.getByText(/Local context:/)).toHaveTextContent(
      'Veil — position unknown',
    );
    fireEvent.click(screen.getByText('Pick world'));
    fireEvent.click(
      screen.getByRole('button', { name: 'Return to declared location' }),
    );
    expect(screen.getByRole('heading', { name: 'Veil' })).toHaveFocus();
  });
  it('acquires observations on declaration, retains them after leaving, and does not acquire on inspection', () => {
    const world = 'world' as KnowledgeId;
    const context = {
      ...STARTER_CONTEXT,
      disclosures: [
        {
          id: 'world-observation',
          revision: '1',
          location: world,
          mode: 'observation' as const,
          change: {
            sources: [{ id: 'local-eyes', description: 'Direct observation' }],
            observations: [
              {
                id: 'local-report',
                source: 'local-eyes',
                description: 'Seen on arrival',
              },
            ],
            claims: [
              {
                id: 'local-name',
                subject: world,
                field: 'name' as const,
                value: 'Newly seen',
                precision: 'exact' as const,
                evidence: ['local-report'],
              },
            ],
          },
        },
      ],
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.queryByText(/Seen on arrival/)).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getByText(/Seen on arrival/)).toHaveTextContent(
      'Direct observation',
    );
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Quay' },
      ),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    fireEvent.click(screen.getByText('Pick world'));
    expect(screen.getByText(/Seen on arrival/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(screen.getAllByText(/Seen on arrival/)).toHaveLength(1);
  });
  it('focuses a location positioned by its declaration observation', () => {
    navigation.focus.mockClear();
    navigation.reset.mockClear();
    const moon = 'moon' as KnowledgeId;
    const context = {
      ...STARTER_CONTEXT,
      disclosures: [
        {
          id: 'moon-position',
          revision: '1',
          location: moon,
          mode: 'observation' as const,
          change: {
            claims: [
              {
                id: 'observed-moon-position',
                subject: moon,
                field: 'position' as const,
                value: [11, 0, 0] as const,
                precision: 'exact' as const,
                evidence: ['survey-record'],
              },
            ],
          },
        },
      ],
    };
    render(<AtlasShell knowledge={STARTER_KNOWLEDGE} context={context} />);
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Known places' })).getByRole(
        'button',
        { name: 'Lantern' },
      ),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Set as declared location' }),
    );
    expect(navigation.focus).toHaveBeenCalledWith(moon);
    expect(navigation.reset).not.toHaveBeenCalled();
  });
});
